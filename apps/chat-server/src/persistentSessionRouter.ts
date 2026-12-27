import express from "express";

import { log } from "./log.js";
import { memberSession } from "./memberSession.js";
import { fetchStaffAccount, fetchUser } from "./payloadClient.js";
import {
  createPersistentSession,
  isPersistentSessionActive,
  persistentSessionId,
  renewPersistentSession,
  revokePersistentSession,
  type PersistentIdentity,
} from "./persistentSessions.js";
import { signToken, verifyToken } from "./tokens.js";

const COOKIE_NAME = "winkly.session";
const COOKIE_AGE_MS = 400 * 24 * 60 * 60_000;

export function requireActivePersistentSession(secret: string) {
  return async (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    const header = req.get("authorization") ?? "";
    const claims =
      secret && header.startsWith("Bearer ")
        ? verifyToken(header.slice(7), { secret })
        : undefined;
    if (!claims?.sessionId) return next();
    try {
      if (!(await isPersistentSessionActive(claims.sessionId, claims)))
        return res.status(401).json({ error: "invalid_token" });
      return next();
    } catch (error) {
      log.error("Failed to check the persistent session", error);
      return res.status(503).json({ error: "unavailable" });
    }
  };
}

export function createPersistentSessionRouter(options: {
  secret: string;
  webOrigin: string;
  accessTokenTtlMs: number;
  onSessionRevoked?: (sessionId: string) => Promise<void>;
}): express.Router {
  const router = express.Router();
  const cookieOptions = {
    httpOnly: true,
    secure: new URL(options.webOrigin).protocol === "https:",
    sameSite: "strict" as const,
    path: "/api/session",
  };
  const cookieValue = (req: express.Request) => {
    const cookie = (req.get("cookie") ?? "")
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${COOKIE_NAME}=`));
    return cookie?.slice(COOKIE_NAME.length + 1);
  };
  const setCookie = (res: express.Response, value: string) =>
    res.cookie(COOKIE_NAME, value, { ...cookieOptions, maxAge: COOKIE_AGE_MS });
  const clearCookie = (res: express.Response) =>
    res.clearCookie(COOKIE_NAME, cookieOptions);

  router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!options.secret) return res.status(503).json({ error: "unavailable" });
    if (req.get("origin") !== options.webOrigin)
      return res.status(403).json({ error: "forbidden" });
    next();
  });

  async function accessSession(
    identity: PersistentIdentity,
    sessionId: string,
  ) {
    if (identity.role === "member") {
      const user = await fetchUser(identity.sub);
      return user
        ? {
            kind: "member" as const,
            ...memberSession(
              user,
              options.secret,
              identity.authProvider,
              options.accessTokenTtlMs,
              sessionId,
            ),
          }
        : undefined;
    }
    const staff = await fetchStaffAccount(identity.sub);
    if (
      !staff?.displayName ||
      !["moderator", "super-admin"].includes(staff.role)
    )
      return undefined;
    const token = signToken(
      {
        sub: staff.id,
        name: staff.displayName,
        role: "moderator",
        sessionId,
        ...(identity.authProvider
          ? { authProvider: identity.authProvider }
          : {}),
      },
      { secret: options.secret, ttlMs: options.accessTokenTtlMs },
    );
    return {
      kind: "moderator" as const,
      token,
      name: staff.displayName,
      role: "moderator" as const,
      expiresAt: Date.now() + options.accessTokenTtlMs,
    };
  }

  router.post("/start", async (req, res) => {
    const header = req.get("authorization") ?? "";
    const claims = header.startsWith("Bearer ")
      ? verifyToken(header.slice(7), { secret: options.secret })
      : undefined;
    if (!claims) return res.status(401).json({ error: "invalid_token" });
    const identity: PersistentIdentity = {
      sub: claims.sub,
      role: claims.role,
      ...(claims.authProvider ? { authProvider: claims.authProvider } : {}),
    };
    try {
      const next = await createPersistentSession(identity, options.secret);
      try {
        const sessionId = persistentSessionId(next, options.secret);
        if (!sessionId) throw new Error("Invalid new persistent session");
        const access = await accessSession(identity, sessionId);
        if (!access) {
          await revokePersistentSession(next, options.secret);
          return res.status(401).json({ error: "invalid_token" });
        }
        const previousId = await revokePersistentSession(
          cookieValue(req),
          options.secret,
        );
        if (previousId) await options.onSessionRevoked?.(previousId);
        setCookie(res, next);
        return res.json(access);
      } catch (error) {
        await revokePersistentSession(next, options.secret);
        throw error;
      }
    } catch (error) {
      log.error("Failed to create a persistent session", error);
      return res.status(503).json({ error: "unavailable" });
    }
  });

  router.post("/renew", async (req, res) => {
    try {
      const session = await renewPersistentSession(
        cookieValue(req),
        options.secret,
      );
      if (!session) {
        clearCookie(res);
        return res.status(401).json({ error: "invalid_token" });
      }
      const sessionId = persistentSessionId(session.credential, options.secret);
      if (!sessionId) throw new Error("Invalid renewed persistent session");
      const access = await accessSession(session.identity, sessionId);
      if (!access) {
        const revokedId = await revokePersistentSession(
          session.credential,
          options.secret,
        );
        if (revokedId) await options.onSessionRevoked?.(revokedId);
        clearCookie(res);
        return res.status(401).json({ error: "invalid_token" });
      }
      setCookie(res, session.credential);
      return res.json(access);
    } catch (error) {
      log.error("Failed to renew a persistent session", error);
      return res.status(503).json({ error: "unavailable" });
    }
  });

  router.post("/end", async (req, res) => {
    try {
      const sessionId = await revokePersistentSession(
        cookieValue(req),
        options.secret,
      );
      if (sessionId) await options.onSessionRevoked?.(sessionId);
      clearCookie(res);
      return res.json({ ok: true });
    } catch (error) {
      log.error("Failed to revoke a persistent session", error);
      return res.status(503).json({ error: "unavailable" });
    }
  });

  return router;
}

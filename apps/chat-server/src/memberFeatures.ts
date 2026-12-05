import express from "express";
import rateLimit from "express-rate-limit";
import {
  memberCommandSchema,
  memberReplySchema,
  type MemberCommand,
  type MemberProfile,
  type MemberReply,
} from "../../../shared/memberProtocol.mjs";
import { env } from "./env.js";
import { hashIdentifier, hashMember, memberGuestId } from "./identity.js";
import { isBanned } from "./bans.js";
import { log } from "./log.js";
import { memberIdOfTag } from "./members.js";
import { isReactionEmoji } from "./reactions.js";
import { verifyToken } from "./tokens.js";

export async function requestMemberAction(
  command: MemberCommand,
  actor?: number,
  timeoutMs = 10000,
) {
  const response = await fetch(`${env.PAYLOAD_URL}/api/member-actions`, {
    method: "POST",
    headers: {
      Authorization: `admins API-Key ${env.PAYLOAD_SERVICE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ actor, command }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    const body: unknown = await response.json();
    const code =
      body &&
      typeof body === "object" &&
      "error" in body &&
      typeof body.error === "string"
        ? body.error
        : "unavailable";
    throw new MemberFeatureError(code, response.status);
  }
  return memberReplySchema.parse(await response.json());
}

class MemberFeatureError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function publicReply(reply: MemberReply): MemberReply {
  const profile = (value: MemberProfile): MemberProfile => {
    const id = Number(value.id);
    if (!Number.isSafeInteger(id) || id <= 0)
      throw new Error("Invalid member profile identity");
    return { ...value, id: memberGuestId(id) };
  };
  switch (reply.kind) {
    case "profile":
      return { ...reply, profile: profile(reply.profile) };
    case "conversation":
      return { ...reply, profile: profile(reply.profile) };
    case "inbox":
      return {
        ...reply,
        requests: reply.requests.map((request) => ({
          ...request,
          profile: profile(request.profile),
        })),
        conversations: reply.conversations.map(profile),
      };
    case "blocked":
      return {
        ...reply,
        people: reply.people.map((person) => ({
          ...person,
          profile: profile(person.profile),
        })),
      };
    case "favorites":
      return { ...reply, people: reply.people.map(profile) };
    case "ok":
      return reply;
    case "unread":
      return reply;
  }
}

export function createMemberFeaturesRouter(secret: string) {
  const router = express.Router();
  router.post(
    "/members",
    (req, res, next) => {
      const header = req.get("authorization") ?? "";
      const claims = header.startsWith("Bearer ")
        ? verifyToken(header.slice(7), { secret })
        : undefined;
      if (!secret || claims?.role !== "member")
        return void res.status(401).json({ error: "invalid_token" });
      res.locals.memberId = claims.sub;
      next();
    },
    rateLimit({
      windowMs: 60000,
      limit: 120,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: { error: "member_message_limit" },
      keyGenerator: (_req, res) => {
        const actor: unknown = res.locals.memberId;
        if (typeof actor !== "number")
          throw new Error("Missing authenticated member identity");
        return `member:${actor}`;
      },
    }),
    express.json({ limit: "16kb" }),
    async (req, res) => {
      const actor: unknown = res.locals.memberId;
      if (typeof actor !== "number")
        return void res.status(401).json({ error: "invalid_token" });
      const parsed = memberCommandSchema.safeParse(req.body);
      if (!parsed.success || parsed.data.action === "prune")
        return void res.status(400).json({ error: "invalid_member_request" });
      if (parsed.data.action === "react" && !isReactionEmoji(parsed.data.emoji))
        return void res.status(400).json({ error: "invalid_member_request" });
      try {
        let command = parsed.data;
        if (command.action === "send" || command.action === "introduction") {
          if (!req.ip) throw new Error("Missing member request address");
          const bans = await Promise.all([
            isBanned(hashMember(actor)),
            isBanned(hashIdentifier(req.ip)),
          ]);
          if (bans.some(Boolean))
            return void res.status(403).json({ error: "banned" });
        }
        if ("target" in command) {
          if (typeof command.target !== "string")
            return void res
              .status(400)
              .json({ error: "invalid_member_target" });
          const target =
            command.target === "self" || command.target === memberGuestId(actor)
              ? actor
              : await memberIdOfTag(command.target);
          if (!target)
            return void res.status(404).json({ error: "member_not_found" });
          command = { ...command, target };
        }
        res.json(publicReply(await requestMemberAction(command, actor)));
      } catch (error) {
        if (error instanceof MemberFeatureError && error.status < 500)
          return void res.status(error.status).json({ error: error.message });
        log.error("Member request failed", error);
        res.status(503).json({ error: "unavailable" });
      }
    },
  );
  return router;
}

export function startMemberFeaturesPrune(): NodeJS.Timeout {
  let pruning = false;
  const prune = async () => {
    if (pruning) return;
    pruning = true;
    try {
      // The first call at startup can wait on the admin's cold start (a dev compile takes over 10s).
      await requestMemberAction({ action: "prune" }, undefined, 60000);
    } catch (error) {
      log.error("Failed to prune member messages and evidence", error);
    } finally {
      pruning = false;
    }
  };
  void prune();
  return setInterval(() => void prune(), 5 * 60 * 1000);
}

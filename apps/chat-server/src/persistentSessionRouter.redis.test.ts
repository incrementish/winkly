import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { Redis } from "ioredis";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const mocks = vi.hoisted(() => ({
  redis: undefined as Redis | undefined,
  fetchUser: vi.fn(),
  fetchStaffAccount: vi.fn(),
}));
vi.mock("./redis.js", async () => {
  const { Redis } = await import("ioredis");
  mocks.redis = new Redis(process.env.TEST_REDIS_URL ?? "redis://localhost", {
    lazyConnect: true,
  });
  return { redis: mocks.redis };
});
vi.mock("./payloadClient.js", () => ({
  fetchUser: mocks.fetchUser,
  fetchStaffAccount: mocks.fetchStaffAccount,
}));
vi.mock("./env.js", () => ({ env: { TEST_ACCESS_TOKEN_TTL_MS: 30 } }));

const { createPersistentSessionRouter, requireActivePersistentSession } =
  await import("./persistentSessionRouter.js");
const { signToken, verifyToken } = await import("./tokens.js");
const secret = "a-secret-that-is-long-enough-for-tests";
const origin = "http://localhost:5173";

describe.skipIf(!process.env.TEST_REDIS_URL)(
  "persistent session HTTP flow",
  () => {
    let server: http.Server;
    let base: string;
    let activeCookie: string | undefined;
    const onSessionRevoked = vi.fn(async (_id: string) => {});
    beforeAll(async () => {
      const app = express();
      app.use(requireActivePersistentSession(secret));
      app.get("/protected", (_req, res) => res.json({ ok: true }));
      app.use(
        "/api/session",
        createPersistentSessionRouter({
          secret,
          webOrigin: origin,
          accessTokenTtlMs: 30_000,
          onSessionRevoked,
        }),
      );
      server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, resolve));
      base = `http://localhost:${(server.address() as AddressInfo).port}/api/session`;
    });
    afterAll(async () => {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
      mocks.redis?.disconnect();
    });
    afterEach(async () => {
      if (activeCookie)
        await fetch(`${base}/end`, {
          method: "POST",
          headers: { Origin: origin, Cookie: activeCookie },
        });
      activeCookie = undefined;
      onSessionRevoked.mockReset();
      onSessionRevoked.mockResolvedValue(undefined);
    });

    it.each(["member", "moderator"] as const)(
      "renews a %s after its access token expires and revokes it on sign-out",
      async (role) => {
        mocks.fetchUser.mockResolvedValue({
          id: 42,
          nickname: "member",
          displayName: "Member",
          provider: "password",
          avatar: "other",
        });
        mocks.fetchStaffAccount.mockResolvedValue({
          id: 42,
          displayName: "Staff",
          role: "moderator",
        });
        const token = signToken(
          { sub: 42, name: "Person", role },
          { secret, ttlMs: 300 },
        );
        const start = await fetch(`${base}/start`, {
          method: "POST",
          headers: { Origin: origin, Authorization: `Bearer ${token}` },
        });
        expect(start.status).toBe(200);
        const cookieHeader = start.headers.get("set-cookie");
        expect(cookieHeader).toContain("HttpOnly");
        expect(cookieHeader).toContain("SameSite=Strict");
        const cookie = cookieHeader!.split(";")[0]!;
        activeCookie = cookie;
        await new Promise((resolve) => setTimeout(resolve, 350));
        expect(verifyToken(token, { secret })).toBeUndefined();
        const renew = await fetch(`${base}/renew`, {
          method: "POST",
          headers: { Origin: origin, Cookie: cookie },
        });
        expect(renew.status).toBe(200);
        const access = (await renew.json()) as { kind: string; token: string };
        expect(access.kind).toBe(role);
        expect(verifyToken(access.token, { secret })).toMatchObject({ role });
        const protectedUrl = new URL("/protected", base);
        const beforeEnd = await fetch(protectedUrl, {
          headers: { Authorization: `Bearer ${access.token}` },
        });
        expect(beforeEnd.status).toBe(200);
        const currentCookie = renew.headers.get("set-cookie")!.split(";")[0]!;
        activeCookie = currentCookie;
        const end = await fetch(`${base}/end`, {
          method: "POST",
          headers: { Origin: origin, Cookie: currentCookie },
        });
        expect(end.status).toBe(200);
        const afterEnd = await fetch(protectedUrl, {
          headers: { Authorization: `Bearer ${access.token}` },
        });
        expect(afterEnd.status).toBe(401);
        const after = await fetch(`${base}/renew`, {
          method: "POST",
          headers: { Origin: origin, Cookie: currentCookie },
        });
        expect(after.status).toBe(401);
      },
    );

    it("rejects cross-origin session operations", async () => {
      const response = await fetch(`${base}/renew`, {
        method: "POST",
        headers: { Origin: "https://other.example" },
      });
      expect(response.status).toBe(403);
    });

    it("refuses guest credentials and revokes sessions for removed accounts", async () => {
      const guest = await fetch(`${base}/start`, {
        method: "POST",
        headers: { Origin: origin, Authorization: "Bearer guest" },
      });
      expect(guest.status).toBe(401);
      mocks.fetchUser.mockResolvedValue({
        id: 42,
        nickname: "member",
        displayName: "Member",
        provider: "password",
        avatar: "other",
      });
      const token = signToken(
        { sub: 42, name: "Member", role: "member" },
        { secret, ttlMs: 60_000 },
      );
      const start = await fetch(`${base}/start`, {
        method: "POST",
        headers: { Origin: origin, Authorization: `Bearer ${token}` },
      });
      expect(start.status).toBe(200);
      activeCookie = start.headers.get("set-cookie")!.split(";")[0]!;
      mocks.fetchUser.mockResolvedValue(undefined);
      const removed = await fetch(`${base}/renew`, {
        method: "POST",
        headers: { Origin: origin, Cookie: activeCookie },
      });
      expect(removed.status).toBe(401);
      mocks.fetchUser.mockResolvedValue({ id: 42 });
      const replay = await fetch(`${base}/renew`, {
        method: "POST",
        headers: { Origin: origin, Cookie: activeCookie },
      });
      expect(replay.status).toBe(401);
    });

    it("retries connection cleanup if sign-out fails after revoking the session", async () => {
      mocks.fetchStaffAccount.mockResolvedValue({
        id: 42,
        displayName: "Staff",
        role: "moderator",
      });
      const token = signToken(
        { sub: 42, name: "Staff", role: "moderator" },
        { secret, ttlMs: 60_000 },
      );
      const start = await fetch(`${base}/start`, {
        method: "POST",
        headers: { Origin: origin, Authorization: `Bearer ${token}` },
      });
      activeCookie = start.headers.get("set-cookie")!.split(";")[0]!;
      onSessionRevoked.mockRejectedValueOnce(new Error("unavailable"));
      const logger = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        const end = () =>
          fetch(`${base}/end`, {
            method: "POST",
            headers: { Origin: origin, Cookie: activeCookie! },
          });
        expect((await end()).status).toBe(503);
        expect((await end()).status).toBe(200);
        expect(onSessionRevoked).toHaveBeenCalledTimes(2);
      } finally {
        logger.mockRestore();
      }
    });
  },
);

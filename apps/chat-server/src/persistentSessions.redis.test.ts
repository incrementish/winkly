import { Redis } from "ioredis";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ current: undefined as Redis | undefined }));
vi.mock("./redis.js", async () => {
  const { Redis } = await import("ioredis");
  client.current = new Redis(
    process.env.TEST_REDIS_URL ?? "redis://localhost",
    {
      lazyConnect: true,
    },
  );
  return { redis: client.current };
});

const {
  createPersistentSession,
  renewPersistentSession,
  revokePersistentSession,
} = await import("./persistentSessions.js");

describe.skipIf(!process.env.TEST_REDIS_URL)(
  "persistent sessions against Redis",
  () => {
    const secret = "a-secret-that-is-long-enough-for-tests";
    const identity = {
      sub: 42,
      role: "member" as const,
      authProvider: "password",
    };
    let latest: string | undefined;

    afterEach(async () => {
      if (latest) await revokePersistentSession(latest, secret);
      latest = undefined;
    });
    afterAll(() => client.current?.disconnect());

    it("renews and rotates across concurrent tabs, and revokes the session", async () => {
      const original = await createPersistentSession(identity, secret, 1000);
      latest = original;
      expect(await renewPersistentSession(original, secret, 2000)).toEqual({
        identity,
        credential: original,
      });
      const [first, second] = await Promise.all([
        renewPersistentSession(original, secret, 61_000),
        renewPersistentSession(original, secret, 61_000),
      ]);
      expect(first?.identity).toEqual(identity);
      expect(first?.credential).not.toBe(original);
      expect(second).toEqual(first);
      latest = first!.credential;
      expect(
        await renewPersistentSession(original, "wrong secret", 62_000),
      ).toBeUndefined();
      const newer = await renewPersistentSession(latest, secret, 121_000);
      latest = newer!.credential;
      expect(
        await renewPersistentSession(original, secret, 121_000),
      ).toBeUndefined();
      await revokePersistentSession(latest, secret);
      expect(
        await renewPersistentSession(latest, secret, 122_000),
      ).toBeUndefined();
    });
  },
);

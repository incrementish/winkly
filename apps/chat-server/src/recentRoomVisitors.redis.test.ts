import { randomUUID } from "crypto";
import { Redis } from "ioredis";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const client = vi.hoisted(() => ({ current: undefined as Redis | undefined }));
const getActiveBanHashes = vi.hoisted(() => vi.fn());
vi.mock("./bans.js", () => ({ getActiveBanHashes }));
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
  RECENT_ROOM_VISITOR_MS,
  forgetRecentVisitor,
  recentRoomVisitors,
  rememberRecentVisitor,
} = await import("./recentRoomVisitors.js");

describe.skipIf(!process.env.TEST_REDIS_URL)("recent visitors in Redis", () => {
  let slug: string;
  let guestId: string;
  const redis = () => client.current!;
  const visitor = () => ({
    guestId,
    nickname: "Alice",
    role: "guest" as const,
    avatar: "other" as const,
    ipHash: "address-hash",
    identityHash: "identity-hash",
  });
  const visitorKey = () => `chatter:recent-visitor:${guestId}:${slug}`;
  const indexKey = () => `chatter:recent-room:${slug}`;
  const forgottenKey = () => `chatter:forgotten-visitor:${guestId}`;

  beforeEach(async () => {
    if (redis().status === "wait") await redis().connect();
    slug = `recent-test-${randomUUID()}`;
    guestId = randomUUID();
    getActiveBanHashes.mockReset().mockResolvedValue(new Set<string>());
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await redis().del(visitorKey(), indexKey(), forgottenKey());
  });

  afterAll(() => redis().disconnect());

  it("expires visitor records after exactly the 30-minute window", async () => {
    const now = Date.now();
    await rememberRecentVisitor(slug, visitor());
    const [stored] = await recentRoomVisitors(slug);
    expect(stored).toMatchObject({ nickname: "Alice" });
    expect(stored).not.toHaveProperty("identityHash");
    expect(stored?.expiresAt).toBeGreaterThanOrEqual(
      now + RECENT_ROOM_VISITOR_MS,
    );
    expect(stored?.expiresAt).toBeLessThanOrEqual(
      Date.now() + RECENT_ROOM_VISITOR_MS,
    );
    const ttl = await redis().pttl(visitorKey());
    expect(ttl).toBeGreaterThan(RECENT_ROOM_VISITOR_MS - 5_000);
    expect(ttl).toBeLessThanOrEqual(RECENT_ROOM_VISITOR_MS);

    vi.spyOn(Date, "now").mockReturnValue(now + RECENT_ROOM_VISITOR_MS + 100);
    expect(await recentRoomVisitors(slug)).toEqual([]);
  });

  it("filters bans and prevents a deleted account from being remembered again", async () => {
    await rememberRecentVisitor(slug, visitor());
    getActiveBanHashes.mockResolvedValue(new Set(["identity-hash"]));
    expect(await recentRoomVisitors(slug)).toEqual([]);

    getActiveBanHashes.mockResolvedValue(new Set<string>());
    expect(await forgetRecentVisitor(guestId)).toEqual([slug]);
    await rememberRecentVisitor(slug, visitor());
    expect(await recentRoomVisitors(slug)).toEqual([]);
    expect(await redis().exists(visitorKey())).toBe(0);
  });

  it("does not save a departure delayed beyond the retention window", async () => {
    vi.spyOn(Date, "now").mockReturnValue(
      Date.now() - RECENT_ROOM_VISITOR_MS - 1_000,
    );
    await rememberRecentVisitor(slug, visitor());
    expect(await redis().exists(visitorKey())).toBe(0);
    expect(await redis().exists(indexKey())).toBe(0);
  });
});

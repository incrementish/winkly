import { z } from "zod";

import { avatarSchema, pictureSchema } from "./avatars.js";
import { getActiveBanHashes } from "./bans.js";
import { redis } from "./redis.js";
import { chatRoleSchema, ROLE_RULES } from "./roles.js";

export const RECENT_ROOM_VISITOR_MS = 30 * 60 * 1000;

const visitorSchema = z.object({
  guestId: z.string(),
  nickname: z.string(),
  role: chatRoleSchema,
  avatar: avatarSchema,
  picture: pictureSchema.optional(),
  age: z.number().optional(),
  ipHash: z.string(),
  identityHash: z.string(),
  expiresAt: z.number(),
});

export type StoredRecentVisitor = z.infer<typeof visitorSchema>;
export type RecentVisitor = Omit<
  StoredRecentVisitor,
  "ipHash" | "identityHash"
>;

const indexKey = (slug: string) => `chatter:recent-room:${slug}`;
const visitorPrefix = (guestId: string) => `chatter:recent-visitor:${guestId}:`;
const visitorKey = (slug: string, guestId: string) =>
  `${visitorPrefix(guestId)}${slug}`;
const forgottenKey = (guestId: string) =>
  `chatter:forgotten-visitor:${guestId}`;

const REMEMBER_SCRIPT = `
if redis.call("EXISTS", KEYS[3]) == 1 then return 0 end
local time = redis.call("TIME")
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local ttl = tonumber(ARGV[2]) - now
if ttl <= 0 then return 0 end
local previous = redis.call("ZSCORE", KEYS[1], ARGV[1])
if previous and tonumber(previous) > tonumber(ARGV[2]) then return 0 end
redis.call("SET", KEYS[2], ARGV[3], "PX", ttl)
redis.call("ZADD", KEYS[1], ARGV[2], ARGV[1])
if redis.call("PTTL", KEYS[1]) < ttl then redis.call("PEXPIRE", KEYS[1], ttl) end
return 1
`;

export async function rememberRecentVisitor(
  slug: string,
  visitor: Omit<StoredRecentVisitor, "expiresAt">,
): Promise<void> {
  const expiresAt = Date.now() + RECENT_ROOM_VISITOR_MS;
  await redis.eval(
    REMEMBER_SCRIPT,
    3,
    indexKey(slug),
    visitorKey(slug, visitor.guestId),
    forgottenKey(visitor.guestId),
    visitor.guestId,
    expiresAt,
    JSON.stringify({ ...visitor, expiresAt }),
  );
}

export async function removeRecentVisitor(
  slug: string,
  guestId: string,
): Promise<void> {
  const results = await redis
    .multi()
    .zrem(indexKey(slug), guestId)
    .del(visitorKey(slug, guestId))
    .exec();
  const failure = results?.find(([error]) => error)?.[0];
  if (failure) throw failure;
  if (!results) throw new Error("Redis discarded the recent visitor removal");
}

export async function forgetRecentVisitor(guestId: string): Promise<string[]> {
  await redis.set(forgottenKey(guestId), "1", "PX", RECENT_ROOM_VISITOR_MS);
  const prefix = visitorPrefix(guestId);
  const rooms: string[] = [];
  let cursor = "0";
  do {
    const [next, keys] = await redis.scan(
      cursor,
      "MATCH",
      `${prefix}*`,
      "COUNT",
      100,
    );
    cursor = next;
    for (const key of keys) {
      const slug = key.slice(prefix.length);
      await removeRecentVisitor(slug, guestId);
      rooms.push(slug);
    }
  } while (cursor !== "0");
  return rooms;
}

export async function recentRoomVisitors(
  slug: string,
): Promise<RecentVisitor[]> {
  const now = Date.now();
  const index = indexKey(slug);
  const ids = await redis.zrangebyscore(index, now + 1, "+inf");
  await redis.zremrangebyscore(index, "-inf", now);
  if (!ids.length) return [];

  const [entries, forgotten, banned] = await Promise.all([
    redis.mget(ids.map((id) => visitorKey(slug, id))),
    redis.mget(ids.map(forgottenKey)),
    getActiveBanHashes(),
  ]);
  const visitors: RecentVisitor[] = [];
  for (const [index, entry] of entries.entries()) {
    if (entry === null || forgotten[index] !== null) continue;
    const stored = visitorSchema.parse(JSON.parse(entry));
    if (stored.expiresAt <= Date.now()) continue;
    if (
      !ROLE_RULES[stored.role].ignoresIpBans &&
      (banned.has(stored.ipHash) || banned.has(stored.identityHash))
    )
      continue;
    const { ipHash: _ipHash, identityHash: _identityHash, ...visitor } = stored;
    visitors.push(visitor);
  }
  return visitors;
}

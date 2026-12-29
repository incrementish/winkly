import crypto from "node:crypto";
import { z } from "zod";

import { avatarSchema, pictureSchema } from "./avatars.js";
import { env } from "./env.js";
import { redis } from "./redis.js";
import { MAX_REACTION_KINDS, MAX_REACTORS_PER_EMOJI } from "./reactions.js";
import { chatRoleSchema } from "./roles.js";
import {
  messageReportSchema,
  REPORT_MESSAGE_LIMIT,
  type MessageReport,
} from "../../../shared/reportDetails.mjs";
import { SIDEBAR_UNREAD_EXACT_LIMIT } from "../../../shared/memberProtocol.mjs";

// Who reacted with an emoji, in the order the emojis were first used.
const reactionsSchema = z
  .array(
    z.object({
      emoji: z.string(),
      users: z.array(z.object({ guestId: z.string(), nickname: z.string() })),
    }),
  )
  .catch([]);

export type Reactions = z.infer<typeof reactionsSchema>;

const messageFields = {
  id: z.string(),
  roomSlug: z.string(),
  sentAt: z.iso.datetime(),
};

// The message a reply answers, as it was when the reply was written. The hash lets a ban remove the quote too.
const quoteSchema = z.object({
  id: z.string(),
  guestId: z.string(),
  nickname: z.string(),
  avatar: avatarSchema.catch("other"),
  picture: pictureSchema.optional().catch(undefined),
  text: z.string(),
  ipHash: z.string(),
});

export type Quote = z.infer<typeof quoteSchema>;

// What is kept: the message plus who sent it (a hash of the IP, the same one bans use). Only the server sees the hash.
const storedSchema = z.object({
  ...messageFields,
  guestId: z.string(),
  nickname: z.string(),
  // Messages stored before roles existed were all from guests.
  role: chatRoleSchema.default("guest"),
  moderatorStyle: z.boolean().optional(),
  avatar: avatarSchema.catch("other"),
  // Only an account's messages have one.
  picture: pictureSchema.optional().catch(undefined),
  text: z.string(),
  mentions: z
    .array(
      z.object({
        guestId: z.string(),
        nickname: z.string(),
        role: chatRoleSchema,
        avatar: avatarSchema,
        picture: pictureSchema.optional(),
        age: z.number().optional(),
      }),
    )
    .optional(),
  replyTo: quoteSchema.optional().catch(undefined),
  // Absent until somebody reacts.
  reactions: reactionsSchema.optional(),
  // Hashes of the addresses that reported the message, so that one person counts once. Absent until it is reported.
  reporters: z.array(z.string()).optional(),
  reports: z.record(z.string(), messageReportSchema).optional(),
  ipHash: z.string(),
});

// What is left of a message after its author was banned: no text, no name, nothing to identify them.
const replacedSchema = z.object({ ...messageFields, banned: z.literal(true) });

// What is left of a message that enough people reported: it stays hidden until a moderator has looked at it.
const hiddenSchema = z.object({ ...messageFields, hidden: z.literal(true) });

const activityFieldsSchema = z.object({
  activityEpoch: z.string().regex(/^[a-f0-9-]{36}$/),
  activitySequence: z.number().int().nonnegative(),
});

// Somebody coming into the room or going out of it, kept among the messages so that a guest who arrives later sees
// what happened before they did. It carries the same hash, so a ban removes it with the messages.
const movementSchema = z.object({
  ...messageFields,
  event: z.enum(["joined", "left"]),
  guestId: z.string(),
  nickname: z.string(),
  ipHash: z.string(),
});

export type StoredMessage = z.infer<typeof storedSchema>;
export type StoredMovement = z.infer<typeof movementSchema>;
export type PublicMovement = Omit<StoredMovement, "ipHash">;
export type PublicMessage =
  | (Omit<StoredMessage, "ipHash" | "reporters" | "reports" | "replyTo"> & {
      replyTo?: Omit<Quote, "ipHash">;
      report?: NonNullable<StoredMessage["reports"]>[string];
      activityCursor?: string;
    })
  | z.infer<typeof replacedSchema>
  | z.infer<typeof hiddenSchema>;

const historyKey = (slug: string) => `chatter:history:${slug}`;
const activityEpochKey = (slug: string) =>
  `chatter:room-activity:${slug}:epoch`;
const activitySequenceKey = (slug: string) =>
  `chatter:room-activity:${slug}:sequence`;

export async function clearHistory(slug: string): Promise<void> {
  await redis.del(
    historyKey(slug),
    activityEpochKey(slug),
    activitySequenceKey(slug),
  );
}

// One Redis list per room, so every server node sees the same history. It expires after a quiet period.
export async function recordMessage(message: StoredMessage): Promise<string> {
  const cursor = await append(message, true);
  if (cursor === null) throw new Error("Redis omitted the activity cursor");
  return cursor;
}

export async function recordMovement(movement: StoredMovement): Promise<void> {
  await append(movement, false);
}

const APPEND_HISTORY_SCRIPT = `
local epoch = redis.call('GET', KEYS[2])
local sequence = redis.call('GET', KEYS[3])
if ARGV[4] == '1' and (not epoch or not sequence or tonumber(sequence) >= 9007199254740991) then
  epoch = ARGV[5]
  redis.call('SET', KEYS[2], epoch)
  redis.call('SET', KEYS[3], '0')
end
local raw = ARGV[1]
if ARGV[4] == '1' then
  redis.call('INCR', KEYS[3])
  local nextSequence = redis.call('GET', KEYS[3])
  raw = string.sub(raw, 1, -2) .. ',"activityEpoch":"' .. epoch ..
    '","activitySequence":' .. nextSequence .. '}'
end
redis.call('RPUSH', KEYS[1], raw)
redis.call('LTRIM', KEYS[1], -tonumber(ARGV[2]), -1)
redis.call('EXPIRE', KEYS[1], ARGV[3])
if epoch and redis.call('EXISTS', KEYS[3]) == 1 then
  redis.call('EXPIRE', KEYS[2], ARGV[3])
  redis.call('EXPIRE', KEYS[3], ARGV[3])
end
if ARGV[4] == '1' then
  return epoch .. ':' .. redis.call('GET', KEYS[3])
end
return 1
`;

const ROOM_ACTIVITY_SCRIPT = `
local epoch = redis.call('GET', KEYS[2])
local sequence = redis.call('GET', KEYS[3])
if not epoch or not sequence then return {false, '0', 0, false} end
local after = ARGV[1] == epoch and tonumber(ARGV[2]) or 0
local excluded = {}
for index = 5, #ARGV do excluded[ARGV[index]] = true end
local entries = redis.call('LRANGE', KEYS[1], 0, -1)
local count = 0
local lastActivityAt = false
for index = 1, #entries do
  local ok, entry = pcall(cjson.decode, entries[index])
  if ok and type(entry) == 'table' and entry.activityEpoch == epoch and
    type(entry.activitySequence) == 'number' and
    type(entry.id) == 'string' and type(entry.text) == 'string' and
    type(entry.guestId) == 'string' and
    not entry.event and not entry.banned and not entry.hidden then
    if not excluded[entry.guestId] or entry.guestId == ARGV[4] then
      lastActivityAt = entry.sentAt
    end
    if entry.activitySequence > after and not excluded[entry.guestId] then
      count = count + 1
      if count == tonumber(ARGV[3]) then break end
    end
  end
end
return {epoch, sequence, count, lastActivityAt}
`;

export async function roomActivitySince(
  slug: string,
  cursor: string | null,
  excludedGuestIds: readonly string[],
  selfGuestId = "",
): Promise<{ cursor: string | null; unread: number; lastActivityAt?: string }> {
  const parsed = cursor?.match(/^([a-f0-9-]{36}):(\d+)$/);
  if (cursor !== null && (!parsed || !Number.isSafeInteger(Number(parsed[2]))))
    throw new Error("Invalid room activity cursor");
  const result = await redis.eval(
    ROOM_ACTIVITY_SCRIPT,
    3,
    historyKey(slug),
    activityEpochKey(slug),
    activitySequenceKey(slug),
    parsed?.[1] ?? "",
    parsed?.[2] ?? "0",
    SIDEBAR_UNREAD_EXACT_LIMIT + 1,
    selfGuestId,
    ...excludedGuestIds,
  );
  if (
    !Array.isArray(result) ||
    result.length !== 4 ||
    (result[0] !== null &&
      (typeof result[0] !== "string" || !/^[a-f0-9-]{36}$/.test(result[0]))) ||
    typeof result[1] !== "string" ||
    !/^\d+$/.test(result[1]) ||
    !Number.isSafeInteger(Number(result[1])) ||
    Number(result[1]) < 0 ||
    !Number.isSafeInteger(result[2]) ||
    result[2] < 0 ||
    result[2] > SIDEBAR_UNREAD_EXACT_LIMIT + 1 ||
    (result[3] !== null && !z.iso.datetime().safeParse(result[3]).success)
  )
    throw new Error("Invalid room activity response");
  return {
    cursor: result[0] === null ? null : `${result[0]}:${result[1]}`,
    unread: result[2],
    ...(result[3] === null ? {} : { lastActivityAt: result[3] }),
  };
}

const awayKey = (slug: string, guestId: string) =>
  `chatter:away:${slug}:${guestId}`;

// A guest who went out of a room is not announced as gone at once, in case they come straight back (a reload, a
// dropped connection). This says they went, for as long as it takes to be sure; it is shared so that any node can
// see it.
export async function markAway(
  slug: string,
  guestId: string,
  forMs: number,
  marker = "1",
): Promise<void> {
  await redis.set(awayKey(slug, guestId), marker, "PX", forMs);
}

const TAKE_AWAY_SCRIPT = `
if redis.call("GET", KEYS[1]) ~= ARGV[1] then return 0 end
return redis.call("DEL", KEYS[1])
`;

// Whether the guest was marked away and is now not: true for the one who comes first, so either their return or the
// end of the wait decides what is announced, never both.
export async function takeAway(
  slug: string,
  guestId: string,
  marker?: string,
): Promise<boolean> {
  if (marker !== undefined) {
    return (
      (await redis.eval(
        TAKE_AWAY_SCRIPT,
        1,
        awayKey(slug, guestId),
        marker,
      )) === 1
    );
  }
  return (await redis.del(awayKey(slug, guestId))) === 1;
}

async function append(
  message: StoredMessage | StoredMovement,
  isMessage: boolean,
): Promise<string | null> {
  const result = await redis.eval(
    APPEND_HISTORY_SCRIPT,
    3,
    historyKey(message.roomSlug),
    activityEpochKey(message.roomSlug),
    activitySequenceKey(message.roomSlug),
    JSON.stringify(message),
    env.ROOM_HISTORY_SIZE,
    env.ROOM_HISTORY_TTL_SECONDS,
    isMessage ? "1" : "0",
    crypto.randomUUID(),
  );
  if (isMessage) {
    if (
      typeof result !== "string" ||
      !/^[a-f0-9-]{36}:\d+$/.test(result) ||
      !Number.isSafeInteger(Number(result.split(":")[1]))
    )
      throw new Error("Invalid room activity cursor from Redis");
    return result;
  }
  if (result !== 1) throw new Error("Redis discarded the history update");
  return null;
}

export function publicQuote({ ipHash: _ipHash, ...quote }: Quote) {
  return quote;
}

// The message a new reply can quote, or nothing when it is gone or no longer shown.
export async function findQuote(
  slug: string,
  messageId: string,
): Promise<Quote | undefined> {
  for (const raw of await redis.lrange(historyKey(slug), 0, -1)) {
    let entry: unknown;
    try {
      entry = JSON.parse(raw);
    } catch {
      continue;
    }
    const stored = storedSchema.safeParse(entry);
    if (stored.success && stored.data.id === messageId) {
      return quoteSchema.parse(stored.data);
    }
  }
  return undefined;
}

export const HISTORY_PAGE_SIZE = 50;

// The newest messages before `before` (or of all), with who came and went between them, and how many messages are
// older still.
export function historyPage(
  history: (PublicMessage | PublicMovement)[],
  before?: string,
): { history: (PublicMessage | PublicMovement)[]; older: number } {
  const end = Math.max(
    before === undefined
      ? history.length
      : history.findIndex((entry) => entry.id === before),
    0,
  );
  let start = end;
  for (let count = 0; start > 0 && count < HISTORY_PAGE_SIZE;) {
    if (!("event" in history[--start]!)) count++;
  }
  const older = history
    .slice(0, start)
    .filter((entry) => !("event" in entry)).length;
  return { history: history.slice(older === 0 ? 0 : start, end), older };
}

function toPublic(
  entry: unknown,
  reporterId?: string,
): PublicMessage | PublicMovement | undefined {
  const replaced = replacedSchema.safeParse(entry);
  if (replaced.success) return replaced.data;

  const hidden = hiddenSchema.safeParse(entry);
  if (hidden.success) return hidden.data;

  const movement = movementSchema.safeParse(entry);
  if (movement.success) {
    const { ipHash: _ipHash, ...rest } = movement.data;
    return rest;
  }

  const stored = storedSchema.safeParse(entry);
  if (!stored.success) return undefined;

  const {
    ipHash: _ipHash,
    reporters: _reporters,
    reports,
    replyTo,
    ...message
  } = stored.data;
  const report = reporterId ? reports?.[reporterId] : undefined;
  const activity = activityFieldsSchema.safeParse(entry);
  return {
    ...message,
    ...(replyTo ? { replyTo: publicQuote(replyTo) } : {}),
    ...(report ? { report } : {}),
    ...(activity.success
      ? {
          activityCursor: `${activity.data.activityEpoch}:${activity.data.activitySequence}`,
        }
      : {}),
  };
}

// What the room remembers, oldest first: the messages, and who came and went between them.
export async function getHistory(
  slug: string,
  reporterId?: string,
): Promise<(PublicMessage | PublicMovement)[]> {
  const entries = await redis.lrange(historyKey(slug), 0, -1);
  const messages: (PublicMessage | PublicMovement)[] = [];

  for (const entry of entries) {
    // A bad entry must not stop a guest from joining, so it is skipped rather than thrown.
    try {
      const message = toPublic(JSON.parse(entry), reporterId);
      if (message) messages.push(message);
    } catch {
      continue;
    }
  }

  return messages;
}

// Runs inside Redis so it cannot interleave with a message being added: the list is rewritten entry by entry
// (LSET keeps the order and the expiry) and the ids that were replaced are returned.
const REPLACE_SCRIPT = `
local banned = {}
for _, hash in ipairs(ARGV) do banned[hash] = true end
local ids = {}
local entries = redis.call('LRANGE', KEYS[1], 0, -1)
for index, raw in ipairs(entries) do
  local ok, message = pcall(cjson.decode, raw)
  if ok and type(message) == 'table' and type(message.replyTo) == 'table' and banned[message.replyTo.ipHash] then
    message.replyTo = nil
    redis.call('LSET', KEYS[1], index - 1, cjson.encode(message))
  end
  if ok and type(message) == 'table' and type(message.ipHash) == 'string' and banned[message.ipHash] then
    if message.event then
      -- Who came and went is dropped, not announced: the client has no placeholder for it.
      redis.call('LSET', KEYS[1], index - 1, cjson.encode({
        id = message.id, roomSlug = message.roomSlug, sentAt = message.sentAt, removed = true
      }))
    else
      redis.call('LSET', KEYS[1], index - 1, cjson.encode({
        id = message.id, roomSlug = message.roomSlug, sentAt = message.sentAt, banned = true
      }))
      table.insert(ids, message.id)
    end
  end
end
return ids
`;

// Replaces the room's remembered messages from these senders with placeholders; returns the ids it changed.
export async function redactMessagesFrom(
  slug: string,
  ipHashes: string[],
): Promise<string[]> {
  if (ipHashes.length === 0) return [];

  const result = await redis.eval(
    REPLACE_SCRIPT,
    1,
    historyKey(slug),
    ...ipHashes,
  );

  return z.array(z.string()).parse(result);
}

// Adds the guest's reaction to a message, or takes it back if they had made it. Runs inside Redis so it cannot
// interleave with other changes to the list: the entry is rewritten in place (LSET keeps the order and the expiry).
// Returns the message's reactions as JSON, or nothing when the message is not (or no longer) in the list.
const REACT_SCRIPT = `
local maxKinds = tonumber(ARGV[5])
local maxUsers = tonumber(ARGV[6])
local entries = redis.call('LRANGE', KEYS[1], 0, -1)
for index, raw in ipairs(entries) do
  local ok, message = pcall(cjson.decode, raw)
  if ok and type(message) == 'table' and message.id == ARGV[1] then
    if message.banned or message.hidden then return nil end
    if message.guestId == ARGV[3] then return 'own' end
    local reactions = message.reactions
    if type(reactions) ~= 'table' then reactions = {} end
    local found = nil
    for position, reaction in ipairs(reactions) do
      if reaction.emoji == ARGV[2] then found = position end
    end
    if found then
      local users = reactions[found].users
      local kept = {}
      local had = false
      for _, user in ipairs(users) do
        if user.guestId == ARGV[3] then had = true else table.insert(kept, user) end
      end
      if had then
        if #kept == 0 then table.remove(reactions, found) else reactions[found].users = kept end
      else
        if #users >= maxUsers then return 'full' end
        table.insert(users, { guestId = ARGV[3], nickname = ARGV[4] })
      end
    else
      if #reactions >= maxKinds then return 'full' end
      table.insert(reactions, { emoji = ARGV[2], users = { { guestId = ARGV[3], nickname = ARGV[4] } } })
    end
    if #reactions == 0 then
      message.reactions = nil
    else
      message.reactions = reactions
    end
    redis.call('LSET', KEYS[1], index - 1, cjson.encode(message))
    if #reactions == 0 then return '[]' end
    return cjson.encode(reactions)
  end
end
return nil
`;

// The outcome of a reaction: how the message's reactions are now, or why nothing changed.
export type ReactionResult =
  | { ok: true; reactions: Reactions }
  | { ok: false; reason: "not_found" | "full" | "own" };

export async function toggleReaction(
  slug: string,
  messageId: string,
  emoji: string,
  who: { guestId: string; nickname: string },
): Promise<ReactionResult> {
  const result = await redis.eval(
    REACT_SCRIPT,
    1,
    historyKey(slug),
    messageId,
    emoji,
    who.guestId,
    who.nickname,
    String(MAX_REACTION_KINDS),
    String(MAX_REACTORS_PER_EMOJI),
  );

  if (result === null || result === undefined) {
    return { ok: false, reason: "not_found" };
  }

  if (result === "full") return { ok: false, reason: "full" };
  if (result === "own") return { ok: false, reason: "own" };

  // An empty Lua table is encoded as an object, so what is not a list is no reactions.
  const parsed: unknown = JSON.parse(z.string().parse(result));

  return { ok: true, reactions: reactionsSchema.parse(parsed) };
}

// A hidden message must not live on in the replies that quote it.
const UNQUOTE_FUNCTION = `
local function unquote(hiddenIds)
  for index, raw in ipairs(redis.call('LRANGE', KEYS[1], 0, -1)) do
    local ok, message = pcall(cjson.decode, raw)
    if ok and type(message) == 'table' and type(message.replyTo) == 'table' and hiddenIds[message.replyTo.id] then
      message.replyTo = nil
      redis.call('LSET', KEYS[1], index - 1, cjson.encode(message))
    end
  end
end
`;

// Adds a report to a message, and replaces the message with a hidden placeholder once enough different addresses have
// reported it (or at once, when ARGV[5] is 1). Runs inside Redis so it cannot interleave with other changes to the list.
// Returns nothing when the message is not (or no longer) a message that can be reported, 'own' for the sender's own
// message, and otherwise JSON: how many addresses have reported it, whether it is now hidden, whether this report was
// a new one, and what a moderator needs to judge it.
const REPORT_SCRIPT = `${UNQUOTE_FUNCTION}
local entries = redis.call('LRANGE', KEYS[1], 0, -1)
for index, raw in ipairs(entries) do
  local ok, message = pcall(cjson.decode, raw)
  if ok and type(message) == 'table' and message.id == ARGV[1] then
    if message.banned or message.hidden or message.removed or message.event then return nil end
    local ipHash = message.ipHash
    if type(ipHash) ~= 'string' then ipHash = '' end
    if message.guestId == ARGV[2] then return 'own' end
    local reporters = message.reporters
    if type(reporters) ~= 'table' then reporters = {} end
    local known = false
    for _, hash in ipairs(reporters) do
      if hash == ARGV[3] then known = true end
    end
    if not known then table.insert(reporters, ARGV[3]) end
    local hidden = #reporters >= tonumber(ARGV[4]) or ARGV[5] == '1'
    if hidden then
      redis.call('LSET', KEYS[1], index - 1, cjson.encode({
        id = message.id, roomSlug = message.roomSlug, sentAt = message.sentAt, hidden = true
      }))
      unquote({ [message.id] = true })
    else
      message.reporters = reporters
      if ARGV[6] ~= '' then
        if type(message.reports) ~= 'table' then message.reports = {} end
        if not message.reports[ARGV[2]] then
          message.reports[ARGV[2]] = cjson.decode(ARGV[6])
        end
      end
      redis.call('LSET', KEYS[1], index - 1, cjson.encode(message))
    end
    return cjson.encode({
      count = #reporters, hidden = hidden, added = not known,
      text = message.text, nickname = message.nickname, guestId = message.guestId, ipHash = ipHash
    })
  end
end
return nil
`;

const reportedSchema = z.object({
  count: z.number(),
  hidden: z.boolean(),
  added: z.boolean(),
  text: z.string(),
  nickname: z.string(),
  guestId: z.string(),
  ipHash: z.string(),
});

export type ReportResult =
  | { ok: true; report: z.infer<typeof reportedSchema> }
  | { ok: false; reason: "not_found" | "own" };

// Records that this guest reported the message. `ipHash` is the reporter's: addresses count once however many
// identities one person makes (people sharing an address can still report each other, they just count as one).
// `hideAt` is how many addresses hide the message; `hideNow` hides it whatever the count (a moderator's report).
export async function reportMessage(
  slug: string,
  messageId: string,
  reporter: { guestId: string; ipHash: string },
  options: {
    hideAt: number;
    hideNow: boolean;
    report?: NonNullable<StoredMessage["reports"]>[string];
  },
): Promise<ReportResult> {
  const result = await redis.eval(
    REPORT_SCRIPT,
    1,
    historyKey(slug),
    messageId,
    reporter.guestId,
    reporter.ipHash,
    String(options.hideAt),
    options.hideNow ? "1" : "0",
    options.report ? JSON.stringify(options.report) : "",
  );

  if (result === null || result === undefined) {
    return { ok: false, reason: "not_found" };
  }

  if (result === "own") return { ok: false, reason: "own" };

  const report = reportedSchema.parse(JSON.parse(z.string().parse(result)));

  return { ok: true, report };
}

const batchReportSchema = z.object({
  id: z.string(),
  guestId: z.string(),
  nickname: z.string(),
  text: z.string(),
  sentAt: z.iso.datetime(),
  ipHash: z.string(),
  count: z.number().int().positive(),
  hidden: z.boolean(),
  added: z.boolean(),
  report: messageReportSchema,
});
const reportBatchSchema = z.object({
  signature: z.string(),
  reports: z.array(batchReportSchema).max(REPORT_MESSAGE_LIMIT),
});
const reportBatchKey = (slug: string, actor: string, key: string) =>
  `chatter:report-batch:${slug}:${actor}:${key}`;

const REPORT_BATCH_SCRIPT = `${UNQUOTE_FUNCTION}
local receipt = redis.call('GET', KEYS[2])
if receipt then
  local saved = cjson.decode(receipt)
  if saved.signature ~= ARGV[7] then return 'reused' end
  return receipt
end
local ids = cjson.decode(ARGV[1])
local selected = {}
for _, id in ipairs(ids) do selected[id] = true end
local found = {}
local sender = nil
for index, raw in ipairs(redis.call('LRANGE', KEYS[1], 0, -1)) do
  local ok, message = pcall(cjson.decode, raw)
  if ok and type(message) == 'table' and selected[message.id] then
    if message.hidden or message.banned or message.removed or message.event then return nil end
    if message.guestId == ARGV[2] then return 'own' end
    if type(message.reports) == 'table' and message.reports[ARGV[2]] then return 'reported' end
    if sender and sender ~= message.guestId then return 'mixed' end
    sender = message.guestId
    found[message.id] = { index = index - 1, message = message }
  end
end
for _, id in ipairs(ids) do if not found[id] then return nil end end
local details = cjson.decode(ARGV[6])
local reports = {}
local hiddenIds = {}
for _, id in ipairs(ids) do
  local entry = found[id]
  local message = entry.message
  local reporters = message.reporters
  if type(reporters) ~= 'table' then reporters = {} end
  local known = false
  for _, hash in ipairs(reporters) do if hash == ARGV[3] then known = true end end
  if not known then table.insert(reporters, ARGV[3]) end
  local hidden = #reporters >= tonumber(ARGV[4]) or ARGV[5] == '1'
  table.insert(reports, {
    id = message.id, guestId = message.guestId, nickname = message.nickname,
    text = message.text, sentAt = message.sentAt, ipHash = message.ipHash or '',
    count = #reporters, hidden = hidden, added = not known, report = details
  })
  if hidden then
    hiddenIds[message.id] = true
    redis.call('LSET', KEYS[1], entry.index, cjson.encode({
      id = message.id, roomSlug = message.roomSlug, sentAt = message.sentAt, hidden = true
    }))
  else
    message.reporters = reporters
    if type(message.reports) ~= 'table' then message.reports = {} end
    if not message.reports[ARGV[2]] then message.reports[ARGV[2]] = details end
    redis.call('LSET', KEYS[1], entry.index, cjson.encode(message))
  end
end
unquote(hiddenIds)
local result = cjson.encode({ signature = ARGV[7], reports = reports })
redis.call('SET', KEYS[2], result, 'EX', ARGV[8])
return result
`;

export async function reportMessages(
  slug: string,
  ids: string[],
  reporter: { guestId: string; ipHash: string },
  key: string,
  options: { hideAt: number; hideNow: boolean; report: MessageReport },
) {
  const signature = JSON.stringify({
    ids,
    reason: options.report.reason,
    note: options.report.note,
  });
  const result = await redis.eval(
    REPORT_BATCH_SCRIPT,
    2,
    historyKey(slug),
    reportBatchKey(slug, reporter.guestId, key),
    JSON.stringify(ids),
    reporter.guestId,
    reporter.ipHash,
    String(options.hideAt),
    options.hideNow ? "1" : "0",
    JSON.stringify(options.report),
    signature,
    String(30 * 24 * 60 * 60),
  );
  if (result === null || result === undefined)
    return { ok: false as const, reason: "not_found" as const };
  if (
    result === "own" ||
    result === "mixed" ||
    result === "reused" ||
    result === "reported"
  )
    return { ok: false as const, reason: result };
  return {
    ok: true as const,
    reports: reportBatchSchema.parse(JSON.parse(z.string().parse(result)))
      .reports,
  };
}

export async function getReportBatch(slug: string, actor: string, key: string) {
  const raw = await redis.get(reportBatchKey(slug, actor, key));
  return raw ? reportBatchSchema.parse(JSON.parse(raw)).reports : [];
}

const WITHDRAW_MESSAGE_REPORTS_SCRIPT = `
local ids = {}
for index, raw in ipairs(redis.call('LRANGE', KEYS[1], 0, -1)) do
  local ok, message = pcall(cjson.decode, raw)
  if ok and type(message) == 'table' and message.guestId == ARGV[2] and
    type(message.reports) == 'table' and message.reports[ARGV[1]] then
    message.reports[ARGV[1]] = nil
    redis.call('LSET', KEYS[1], index - 1, cjson.encode(message))
    table.insert(ids, message.id)
  end
end
return cjson.encode(ids)
`;

export async function withdrawMessageReports(
  slug: string,
  actor: string,
  target: string,
) {
  await redis.eval(
    WITHDRAW_MESSAGE_REPORTS_SCRIPT,
    1,
    historyKey(slug),
    actor,
    target,
  );
}

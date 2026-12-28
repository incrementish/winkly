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

// These run the history's Lua scripts against a real Redis, which the other tests only mock. They are skipped unless
// TEST_REDIS_URL names one (CI has a service container; locally, e.g. redis://localhost:6379/9 on the one from
// docker-compose). Every test uses a room of its own and removes it again.
const URL = process.env.TEST_REDIS_URL;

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
  getHistory,
  clearHistory,
  markAway,
  recordMessage,
  recordMovement,
  roomActivitySince,
  reportMessage,
  reportMessages,
  getReportBatch,
  withdrawMessageReports,
  redactMessagesFrom,
  takeAway,
  toggleReaction,
} = await import("./history.js");
const { MAX_REACTION_KINDS, MAX_REACTORS_PER_EMOJI } =
  await import("./reactions.js");

const redis = () => client.current!;

const reactionsOf = (
  message: Awaited<ReturnType<typeof getHistory>>[number],
) => ("reactions" in message ? message.reactions : undefined);

describe.skipIf(!URL)("history against a real Redis", () => {
  let slug = "";
  const keyOf = () => `chatter:history:${slug}`;
  let n = 0;
  let receiptKeys: string[] = [];

  const message = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    roomSlug: slug,
    guestId: `guest-${id}`,
    nickname: `Nick ${id}`,
    role: "guest" as const,
    avatar: "other" as const,
    text: `hello ${id}`,
    sentAt: new Date(Date.UTC(2026, 9, 3, 12, 0, ++n % 60)).toISOString(),
    ipHash: `hash-${id}`,
    ...extra,
  });

  const who = (name: string) => ({ guestId: `g-${name}`, nickname: name });

  beforeEach(async () => {
    await redis()
      .connect()
      .catch(() => undefined);
    slug = `it-${Math.random().toString(36).slice(2)}`;
    receiptKeys = [];
  });

  afterEach(async () => {
    await clearHistory(slug);
    await redis().del(keyOf(), ...receiptKeys);
  });

  afterAll(() => redis().disconnect());

  it("reports visible message activity and freezes it at the unread limit", async () => {
    const first = message("first");
    await recordMessage(first);
    const read = await roomActivitySince(
      slug,
      null,
      ["self", "blocked"],
      "self",
    );
    const own = message("own", { guestId: "self" });
    await recordMessage(own);
    await recordMessage(message("blocked", { guestId: "blocked" }));
    expect(
      await roomActivitySince(slug, read.cursor, ["self", "blocked"], "self"),
    ).toMatchObject({ unread: 0, lastActivityAt: own.sentAt });
    let sixth = "";
    for (let index = 0; index < 8; index += 1) {
      const next = message(`incoming-${index}`);
      await recordMessage(next);
      if (index === 5) sixth = next.sentAt;
    }
    expect(
      await roomActivitySince(slug, read.cursor, ["self", "blocked"], "self"),
    ).toMatchObject({ unread: 6, lastActivityAt: sixth });
  });

  it("counts at most six room messages after a read cursor and resets with cleared history", async () => {
    expect(await roomActivitySince(slug, null, ["self"])).toMatchObject({
      unread: 0,
    });
    await recordMessage(message("one"));
    await recordMessage(message("two"));
    const read = await roomActivitySince(slug, null, ["self"]);
    expect(read.unread).toBe(2);
    expect(read.cursor).not.toBeNull();
    await recordMovement({
      id: "movement",
      roomSlug: slug,
      event: "joined",
      guestId: "visitor",
      nickname: "Visitor",
      sentAt: new Date().toISOString(),
      ipHash: "hash-visitor",
    });
    await recordMessage(message("own", { guestId: "self" }));
    expect((await roomActivitySince(slug, read.cursor, ["self"])).unread).toBe(
      0,
    );

    for (let index = 0; index < 7; index += 1) {
      await recordMessage(message(`new-${index}`));
      expect(
        (await roomActivitySince(slug, read.cursor, ["self"])).unread,
      ).toBe(Math.min(index + 1, 6));
    }
    const latest = await roomActivitySince(slug, read.cursor, ["self"]);
    expect(
      (await roomActivitySince(slug, latest.cursor, ["self"])).unread,
    ).toBe(0);
    expect(
      (
        await roomActivitySince(
          slug,
          "00000000-0000-0000-0000-000000000000:100",
          ["self"],
        )
      ).unread,
    ).toBe(6);
    await redis().expire(keyOf(), 10);
    await redis().expire(`chatter:room-activity:${slug}:epoch`, 10);
    await redis().expire(`chatter:room-activity:${slug}:sequence`, 10);
    await recordMovement({
      id: "movement-again",
      roomSlug: slug,
      event: "left",
      guestId: "visitor",
      nickname: "Visitor",
      sentAt: new Date().toISOString(),
      ipHash: "hash-visitor",
    });
    expect(await redis().ttl(keyOf())).toBeGreaterThan(10);
    expect(
      await redis().ttl(`chatter:room-activity:${slug}:epoch`),
    ).toBeGreaterThan(10);
    expect(
      await redis().ttl(`chatter:room-activity:${slug}:sequence`),
    ).toBeGreaterThan(10);
    await clearHistory(slug);
    expect((await roomActivitySince(slug, read.cursor, ["self"])).unread).toBe(
      0,
    );
    await recordMessage(message("after-clear"));
    expect((await roomActivitySince(slug, read.cursor, ["self"])).unread).toBe(
      1,
    );
  });

  it("preserves the unread bound when messages are recorded concurrently", async () => {
    const before = await roomActivitySince(slug, null, []);
    const cursors = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        recordMessage(message(`concurrent-${index}`)),
      ),
    );
    const history = await getHistory(slug);
    expect(history).toHaveLength(20);
    expect(
      history.map((entry) => "activityCursor" in entry && entry.activityCursor),
    ).toEqual(cursors);
    expect((await roomActivitySince(slug, before.cursor, [])).unread).toBe(6);
  });

  it("preserves safe-integer cursor sequences and rotates before they overflow", async () => {
    const first = await recordMessage(message("first"));
    await redis().set(
      `chatter:room-activity:${slug}:sequence`,
      "9007199254740989",
    );
    const cursor = await recordMessage(message("near-limit"));
    expect(cursor).toBe(`${first.split(":")[0]}:9007199254740990`);
    expect(await getHistory(slug)).toContainEqual(
      expect.objectContaining({ id: "near-limit", activityCursor: cursor }),
    );
    const last = await recordMessage(message("last"));
    expect(last).toBe(`${first.split(":")[0]}:9007199254740991`);
    const rotated = await recordMessage(message("rotated"));
    expect(rotated).not.toContain(first.split(":")[0]);
    expect(rotated.endsWith(":1")).toBe(true);
    expect((await roomActivitySince(slug, cursor, [])).unread).toBe(1);
  });

  it("does not reveal activity in other rooms through a cursor", async () => {
    const other = `${slug}-other`;
    try {
      await recordMessage(message("first"));
      const before = await roomActivitySince(slug, null, []);
      await recordMessage({ ...message("other"), roomSlug: other });
      expect(await roomActivitySince(slug, before.cursor, [])).toMatchObject({
        cursor: before.cursor,
        unread: 0,
      });
    } finally {
      await clearHistory(other);
    }
  });

  it("recovers when a room's activity keys are lost", async () => {
    await recordMessage(message("before-reset"));
    const before = await roomActivitySince(slug, null, []);
    await redis().del(
      `chatter:room-activity:${slug}:epoch`,
      `chatter:room-activity:${slug}:sequence`,
    );
    await recordMessage(message("after-reset"));
    const after = await roomActivitySince(slug, before.cursor, []);
    expect(after.unread).toBe(1);
    expect(after.cursor?.split(":")[0]).not.toBe(before.cursor?.split(":")[0]);
  });

  it("exposes the recorded cursor without changing message payloads", async () => {
    const stored = message("empty-mentions", { mentions: [] });
    const activityCursor = await recordMessage(stored);
    const history = await getHistory(slug);
    expect(history).toEqual([
      {
        id: stored.id,
        roomSlug: stored.roomSlug,
        guestId: stored.guestId,
        nickname: stored.nickname,
        role: stored.role,
        avatar: stored.avatar,
        text: stored.text,
        sentAt: stored.sentAt,
        mentions: [],
        activityCursor,
      },
    ]);
    expect(JSON.stringify(history)).not.toContain("activityEpoch");
    expect(JSON.stringify(history)).not.toContain("activitySequence");
  });

  it("does not count redacted or evicted messages", async () => {
    const before = await roomActivitySince(slug, null, []);
    await recordMessage(message("redacted"));
    await recordMessage(message("visible"));
    await redactMessagesFrom(slug, ["hash-redacted"]);
    expect((await roomActivitySince(slug, before.cursor, [])).unread).toBe(1);
    for (let index = 0; index < 50; index += 1)
      await recordMovement({
        id: `movement-${index}`,
        roomSlug: slug,
        event: "joined",
        guestId: "visitor",
        nickname: "Visitor",
        sentAt: new Date().toISOString(),
        ipHash: "hash-visitor",
      });
    expect((await roomActivitySince(slug, before.cursor, [])).unread).toBe(0);
  });

  it("atomically reports several messages, retains trusted evidence after moderation, and retries without counting again", async () => {
    await recordMessage({ ...message("a"), guestId: "sender" });
    await recordMessage({ ...message("b"), guestId: "sender" });
    const actor = { guestId: "reader", ipHash: "hash-reader" };
    const key = crypto.randomUUID();
    receiptKeys.push(`chatter:report-batch:${slug}:${actor.guestId}:${key}`);
    const options = {
      hideAt: 3,
      hideNow: true,
      report: {
        reason: "spam" as const,
        note: "My note",
        reportedAt: new Date().toISOString(),
      },
    };
    const first = await reportMessages(slug, ["a", "b"], actor, key, options);
    expect(first).toMatchObject({
      ok: true,
      reports: [
        { id: "a", text: "hello a", count: 1, hidden: true },
        { id: "b", text: "hello b", count: 1, hidden: true },
      ],
    });
    expect(await getHistory(slug, actor.guestId)).toMatchObject([
      { hidden: true },
      { hidden: true },
    ]);
    expect(await reportMessages(slug, ["a", "b"], actor, key, options)).toEqual(
      first,
    );
    expect(await reportMessages(slug, ["a"], actor, key, options)).toEqual({
      ok: false,
      reason: "reused",
    });
    expect(await getReportBatch(slug, "other", key)).toEqual([]);
  });

  it("rejects mixed senders and missing messages before mutating any selected message", async () => {
    await recordMessage(message("a"));
    await recordMessage(message("b"));
    const actor = { guestId: "reader", ipHash: "hash-reader" };
    const key = crypto.randomUUID();
    receiptKeys.push(`chatter:report-batch:${slug}:${actor.guestId}:${key}`);
    const options = {
      hideAt: 3,
      hideNow: false,
      report: {
        reason: "spam" as const,
        note: null,
        reportedAt: new Date().toISOString(),
      },
    };
    expect(await reportMessages(slug, ["a", "b"], actor, key, options)).toEqual(
      { ok: false, reason: "mixed" },
    );
    expect(
      await reportMessages(slug, ["a", "missing"], actor, key, options),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(JSON.stringify(await getHistory(slug, "reader"))).not.toContain(
      '"report"',
    );
    expect(await getReportBatch(slug, "reader", key)).toEqual([]);
  });

  it("rejects another batch for an already reported message while retaining same-key retries", async () => {
    await recordMessage(message("a"));
    const actor = { guestId: "reader", ipHash: "hash-reader" };
    const key = crypto.randomUUID();
    const otherKey = crypto.randomUUID();
    receiptKeys.push(
      `chatter:report-batch:${slug}:${actor.guestId}:${key}`,
      `chatter:report-batch:${slug}:${actor.guestId}:${otherKey}`,
    );
    const options = {
      hideAt: 3,
      hideNow: false,
      report: {
        reason: "spam" as const,
        note: null,
        reportedAt: new Date().toISOString(),
      },
    };
    const result = await reportMessages(slug, ["a"], actor, key, options);
    expect(result).toMatchObject({
      ok: true,
      reports: [{ count: 1, hidden: false }],
    });
    expect(await reportMessages(slug, ["a"], actor, key, options)).toEqual(
      result,
    );
    expect(await reportMessages(slug, ["a"], actor, otherKey, options)).toEqual(
      {
        ok: false,
        reason: "reported",
      },
    );
    expect(await getReportBatch(slug, actor.guestId, otherKey)).toEqual([]);
  });

  it("withdraws only the actor's message metadata, preserving content and community counts", async () => {
    await recordMessage(message("a"));
    const report = {
      reason: "spam" as const,
      note: null,
      reportedAt: new Date().toISOString(),
    };
    const options = { hideAt: 3, hideNow: false, report };
    await reportMessage(
      slug,
      "a",
      { guestId: "reader", ipHash: "reader-hash" },
      options,
    );
    await reportMessage(
      slug,
      "a",
      { guestId: "other", ipHash: "other-hash" },
      options,
    );
    await withdrawMessageReports(slug, "reader", "guest-a");
    expect(await getHistory(slug, "reader")).toMatchObject([
      { text: "hello a" },
    ]);
    expect(JSON.stringify(await getHistory(slug, "reader"))).not.toContain(
      '"report"',
    );
    expect(await getHistory(slug, "other")).toMatchObject([{ report }]);
    expect(
      await reportMessage(
        slug,
        "a",
        { guestId: "third", ipHash: "third-hash" },
        options,
      ),
    ).toMatchObject({ ok: true, report: { count: 3, hidden: true } });
  });
  it("persists your first report privately while retaining content below the moderation threshold", async () => {
    await recordMessage(message("reported"));
    const report = {
      reason: "spam" as const,
      note: "My explanation",
      reportedAt: new Date().toISOString(),
    };
    const reporter = { guestId: "reader", ipHash: "hash-reader" };
    expect(
      await reportMessage(slug, "reported", reporter, {
        hideAt: 3,
        hideNow: false,
        report,
      }),
    ).toMatchObject({ ok: true, report: { count: 1, hidden: false } });
    await reportMessage(slug, "reported", reporter, {
      hideAt: 3,
      hideNow: false,
      report: { ...report, note: "Retry" },
    });
    expect(await getHistory(slug, "reader")).toMatchObject([
      { text: "hello reported", report },
    ]);
    const other = await getHistory(slug, "other");
    expect(other).toMatchObject([{ text: "hello reported" }]);
    expect(JSON.stringify(other)).not.toMatch(
      /"reports?"|explanation|hash-reader/,
    );
    await reportMessage(
      slug,
      "reported",
      { guestId: "mod", ipHash: "hash-mod" },
      { hideAt: 3, hideNow: true },
    );
    expect(await getHistory(slug, "reader")).toMatchObject([{ hidden: true }]);
  });

  describe("recording and reading", () => {
    it("keeps the messages in order, with an expiry, and no more than the history's size", async () => {
      for (let i = 0; i < 55; i++) await recordMessage(message(`m${i}`));

      const history = await getHistory(slug);

      expect(history).toHaveLength(50);
      expect(history[0].id).toBe("m5");
      expect(history.at(-1)?.id).toBe("m54");
      expect(await redis().ttl(keyOf())).toBeGreaterThan(0);
    });

    it("never hands out the sender's IP hash", async () => {
      await recordMessage(message("a"));

      expect(JSON.stringify(await getHistory(slug))).not.toContain("hash-a");
    });
  });

  describe("reacting", () => {
    it("adds a reaction, then takes it back, and drops what nobody has", async () => {
      await recordMessage(message("a"));

      expect(await toggleReaction(slug, "a", "👍", who("Bob"))).toEqual({
        ok: true,
        reactions: [{ emoji: "👍", users: [who("Bob")] }],
      });
      expect(await toggleReaction(slug, "a", "👍", who("Carol"))).toEqual({
        ok: true,
        reactions: [{ emoji: "👍", users: [who("Bob"), who("Carol")] }],
      });
      await toggleReaction(slug, "a", "❤️", who("Bob"));

      const before = (await getHistory(slug))[0];
      expect(before).toMatchObject({
        reactions: [
          { emoji: "👍", users: [who("Bob"), who("Carol")] },
          { emoji: "❤️", users: [who("Bob")] },
        ],
      });

      await toggleReaction(slug, "a", "👍", who("Bob"));
      await toggleReaction(slug, "a", "👍", who("Carol"));
      await toggleReaction(slug, "a", "❤️", who("Bob"));

      const after = (await getHistory(slug))[0];
      expect(reactionsOf(after)).toBeUndefined();
      expect(await toggleReaction(slug, "a", "🔥", who("Bob"))).toEqual({
        ok: true,
        reactions: [{ emoji: "🔥", users: [who("Bob")] }],
      });
    });

    it("keeps the order the emoji were first used in", async () => {
      await recordMessage(message("a"));

      for (const emoji of ["😆", "👍", "🔥"]) {
        await toggleReaction(slug, "a", emoji, who("Bob"));
      }
      await toggleReaction(slug, "a", "👍", who("Carol"));

      const result = await toggleReaction(slug, "a", "😮", who("Bob"));

      expect(result.ok && result.reactions.map((r) => r.emoji)).toEqual([
        "😆",
        "👍",
        "🔥",
        "😮",
      ]);
    });

    it("leaves the rest of the message, the other messages and their order, and the expiry alone", async () => {
      await recordMessage(
        message("a", {
          nickname: 'Ångström "q" / 😆',
          text: "héllo\nwörld ✓ 👍",
        }),
      );
      await recordMessage(message("b"));
      await recordMessage(message("c"));
      const ttl = await redis().ttl(keyOf());

      await toggleReaction(slug, "b", "👍", who("Bob"));

      const history = await getHistory(slug);
      expect(history.map((m) => m.id)).toEqual(["a", "b", "c"]);
      expect(history[0]).toMatchObject({
        nickname: 'Ångström "q" / 😆',
        text: "héllo\nwörld ✓ 👍",
        role: "guest",
        avatar: "other",
      });
      const raw = JSON.parse((await redis().lrange(keyOf(), 1, 1))[0]);
      expect(raw.ipHash).toBe("hash-b");
      expect(await redis().ttl(keyOf())).toBeGreaterThan(ttl - 5);
    });

    it("refuses what is not there, or not a message any more", async () => {
      await recordMessage(message("a"));
      await redactMessagesFrom(slug, ["hash-a"]);

      expect(await toggleReaction(slug, "missing", "👍", who("Bob"))).toEqual({
        ok: false,
        reason: "not_found",
      });
      expect(await toggleReaction(slug, "a", "👍", who("Bob"))).toEqual({
        ok: false,
        reason: "not_found",
      });
    });

    it("refuses a guest's reaction to their own message", async () => {
      await recordMessage(message("a", { guestId: "g-Bob" }));

      expect(await toggleReaction(slug, "a", "👍", who("Bob"))).toEqual({
        ok: false,
        reason: "own",
      });
      expect(reactionsOf((await getHistory(slug))[0])).toBeUndefined();
    });

    it("stops at the most emoji a message may have, but lets one of them be taken back", async () => {
      await recordMessage(message("a"));
      const emojis = Array.from(
        { length: MAX_REACTION_KINDS },
        (_, i) => `e${i}`,
      );

      for (const emoji of emojis) {
        expect((await toggleReaction(slug, "a", emoji, who("Bob"))).ok).toBe(
          true,
        );
      }

      expect(
        await toggleReaction(slug, "a", "one-too-many", who("Bob")),
      ).toEqual({
        ok: false,
        reason: "full",
      });
      expect((await toggleReaction(slug, "a", "e0", who("Bob"))).ok).toBe(true);
    });

    it("stops at the most reactors an emoji may have", async () => {
      await recordMessage(message("a"));

      for (let i = 0; i < MAX_REACTORS_PER_EMOJI; i++) {
        await toggleReaction(slug, "a", "👍", who(`u${i}`));
      }

      expect(await toggleReaction(slug, "a", "👍", who("late"))).toEqual({
        ok: false,
        reason: "full",
      });
    });

    it("does not lose a reaction when many arrive at once", async () => {
      await recordMessage(message("a"));

      await Promise.all(
        Array.from({ length: 40 }, (_, i) =>
          toggleReaction(slug, "a", "👍", who(`u${i}`)),
        ),
      );

      const reactions = reactionsOf((await getHistory(slug))[0]);
      expect(reactions?.[0].users).toHaveLength(40);
    });
  });

  describe("who is away", () => {
    it("does not let an old departure timer consume a newer away interval", async () => {
      await markAway(slug, "g-1", 5_000, "first-departure");
      expect(await takeAway(slug, "g-1")).toBe(true);
      await markAway(slug, "g-1", 5_000, "second-departure");
      expect(await takeAway(slug, "g-1", "first-departure")).toBe(false);
      expect(await takeAway(slug, "g-1", "second-departure")).toBe(true);
      expect(await takeAway(slug, "g-1", "second-departure")).toBe(false);
    });

    it("lets only one timer consume the same away interval atomically", async () => {
      await markAway(slug, "g-1", 5_000, "departure");
      const taken = await Promise.all([
        takeAway(slug, "g-1", "departure"),
        takeAway(slug, "g-1", "departure"),
      ]);
      expect(taken.filter(Boolean)).toHaveLength(1);
    });

    it("is taken once: by the first to ask, and not at all after the time is up", async () => {
      await markAway(slug, "g-1", 5_000);

      expect(await takeAway(slug, "g-1")).toBe(true);
      expect(await takeAway(slug, "g-1")).toBe(false);

      await markAway(slug, "g-2", 20);
      await new Promise((resolve) => setTimeout(resolve, 60));

      expect(await takeAway(slug, "g-2")).toBe(false);
    });
  });

  describe("replacing a banned guest's messages", () => {
    it("replaces exactly their messages with placeholders, reactions included, and says which", async () => {
      await recordMessage(message("a", { ipHash: "bad" }));
      await recordMessage(message("b", { ipHash: "good" }));
      await recordMessage(message("c", { ipHash: "bad" }));
      await toggleReaction(slug, "a", "👍", who("Bob"));

      const ids = await redactMessagesFrom(slug, ["bad"]);

      expect(ids.sort()).toEqual(["a", "c"]);
      const history = await getHistory(slug);
      expect(history.map((m) => m.id)).toEqual(["a", "b", "c"]);
      expect(history[0]).toEqual({
        id: "a",
        roomSlug: slug,
        sentAt: expect.any(String),
        banned: true,
      });
      expect(history[1]).toMatchObject({ id: "b", text: "hello b" });
      expect(history[2]).toMatchObject({ banned: true });
    });

    it("removes who came and went from a banned guest, and keeps the others'", async () => {
      const moved = (id: string, ipHash: string) => ({
        id,
        roomSlug: slug,
        sentAt: new Date(Date.UTC(2026, 9, 3, 12, 0, ++n % 60)).toISOString(),
        event: "joined" as const,
        guestId: `guest-${id}`,
        nickname: `Nick ${id}`,
        ipHash,
      });
      await recordMovement(moved("x", "bad"));
      await recordMovement(moved("y", "good"));
      await recordMessage(message("a", { ipHash: "bad" }));

      const ids = await redactMessagesFrom(slug, ["bad"]);

      expect(ids).toEqual(["a"]);
      const history = await getHistory(slug);
      expect(history.map((m) => m.id)).toEqual(["y", "a"]);
      expect(history[0]).toMatchObject({ event: "joined", nickname: "Nick y" });
      expect(JSON.stringify(history)).not.toContain("Nick x");
    });

    it("leaves messages that were stored without a sender hash alone", async () => {
      await recordMessage(message("a", { ipHash: "" }));

      expect(await redactMessagesFrom(slug, ["bad"])).toEqual([]);
      expect((await getHistory(slug))[0]).toMatchObject({ text: "hello a" });
    });

    it("does nothing for a room with no history", async () => {
      expect(await redactMessagesFrom(slug, ["bad"])).toEqual([]);
    });
  });
});

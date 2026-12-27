import { beforeEach, describe, expect, it, vi } from "vitest";

const redis = vi.hoisted(() => {
  const calls: [string, ...unknown[]][] = [];
  const chain = {
    rpush: (...args: unknown[]) => (calls.push(["rpush", ...args]), chain),
    ltrim: (...args: unknown[]) => (calls.push(["ltrim", ...args]), chain),
    expire: (...args: unknown[]) => (calls.push(["expire", ...args]), chain),
    exec: vi.fn(),
  };

  return {
    calls,
    chain,
    multi: vi.fn(() => chain),
    lrange: vi.fn(),
    eval: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
  };
});

vi.mock("./redis.js", () => ({
  redis: {
    multi: redis.multi,
    lrange: redis.lrange,
    eval: redis.eval,
    set: redis.set,
    del: redis.del,
  },
}));

const {
  clearHistory,
  getHistory,
  markAway,
  recordMessage,
  recordMovement,
  roomActivitySince,
  redactMessagesFrom,
  reportMessage,
  takeAway,
  toggleReaction,
} = await import("./history.js");

// What clients get.
const message = (n: number, roomSlug = "general") => ({
  id: `id-${n}`,
  roomSlug,
  guestId: `guest-${n}`,
  nickname: "Alice",
  role: "guest" as const,
  avatar: "other" as const,
  text: `hello ${n}`,
  sentAt: new Date(Date.UTC(2026, 9, 3, 12, 0, n)).toISOString(),
});

// What is kept: the same plus who sent it, which only the server may know.
const stored = (n: number, roomSlug = "general") => ({
  ...message(n, roomSlug),
  ipHash: `hash-${n}`,
});

const replaced = (n: number, roomSlug = "general") => ({
  id: `id-${n}`,
  roomSlug,
  sentAt: message(n, roomSlug).sentAt,
  banned: true as const,
});

beforeEach(() => {
  redis.calls.length = 0;
  redis.multi.mockClear();
  redis.chain.exec.mockReset().mockResolvedValue([
    [null, 1],
    [null, "OK"],
    [null, 1],
  ]);
  redis.lrange.mockReset().mockResolvedValue([]);
  redis.eval.mockReset().mockResolvedValue([]);
});

describe("recordMessage", () => {
  const cursor = "12345678-1234-1234-1234-123456789abc:1";
  beforeEach(() => {
    redis.eval.mockResolvedValue(cursor);
  });

  it("records the message and its activity cursor atomically", async () => {
    await expect(recordMessage(stored(1))).resolves.toBe(cursor);

    expect(redis.eval).toHaveBeenCalledWith(
      expect.any(String),
      3,
      "chatter:history:general",
      "chatter:room-activity:general:epoch",
      "chatter:room-activity:general:sequence",
      JSON.stringify(stored(1)),
      50,
      3600,
      "1",
      expect.any(String),
    );
  });

  describe("clearHistory", () => {
    it("deletes only the named room's history and propagates failures", async () => {
      redis.del
        .mockReset()
        .mockResolvedValueOnce(1)
        .mockRejectedValueOnce(new Error("redis down"));
      await clearHistory("admin-lab");
      expect(redis.del).toHaveBeenCalledWith(
        "chatter:history:admin-lab",
        "chatter:room-activity:admin-lab:epoch",
        "chatter:room-activity:admin-lab:sequence",
      );
      await expect(clearHistory("admin-lab")).rejects.toThrow("redis down");
    });
  });

  it("keeps each room's history under its own key", async () => {
    await recordMessage(stored(1, "random"));

    expect(redis.eval.mock.calls[0][2]).toBe("chatter:history:random");
  });

  it("fails when Redis rejects the update", async () => {
    redis.eval.mockRejectedValue(new Error("WRONGTYPE"));
    await expect(recordMessage(stored(1))).rejects.toThrow(/WRONGTYPE/);
  });

  it("fails when the update was discarded", async () => {
    redis.eval.mockResolvedValue(null);
    await expect(recordMessage(stored(1))).rejects.toThrow();
  });
});

describe("room activity cursors", () => {
  it("rejects malformed cursors and Redis replies", async () => {
    await expect(roomActivitySince("general", "invalid", [])).rejects.toThrow(
      "Invalid room activity cursor",
    );
    redis.eval.mockResolvedValue(["bad epoch", "0", 0]);
    await expect(roomActivitySince("general", null, [])).rejects.toThrow(
      "Invalid room activity response",
    );
  });
});

describe("getHistory", () => {
  it("returns only the authenticated reader's report details, never the private report map", async () => {
    const report = {
      reason: "spam",
      note: "My note",
      reportedAt: "2026-10-03T12:05:00.000Z",
    };
    redis.lrange.mockResolvedValue([
      JSON.stringify({
        ...stored(1),
        reporters: ["hash-reader"],
        reports: { reader: report },
      }),
    ]);
    expect(await getHistory("general", "reader")).toEqual([
      { ...message(1), report },
    ]);
    expect(await getHistory("general", "other")).toEqual([message(1)]);
    expect(await getHistory("general")).toEqual([message(1)]);
  });
  it("preserves a test-room admin message's non-moderator styling", async () => {
    const entry = {
      ...stored(1, "admin-lab"),
      role: "moderator",
      moderatorStyle: false,
    };
    redis.lrange.mockResolvedValue([JSON.stringify(entry)]);
    expect(await getHistory("admin-lab")).toEqual([
      { ...message(1, "admin-lab"), role: "moderator", moderatorStyle: false },
    ]);
  });
  it("retains the public identities captured for mentions", async () => {
    const mentions = [
      { guestId: "guest-bob", nickname: "Bob", role: "member", avatar: "male" },
    ];
    redis.lrange.mockResolvedValue([
      JSON.stringify({ ...stored(1), mentions }),
    ]);
    expect(await getHistory("general")).toEqual([{ ...message(1), mentions }]);
  });

  it("returns the stored messages oldest first", async () => {
    redis.lrange.mockResolvedValue([
      JSON.stringify(stored(1)),
      JSON.stringify(stored(2)),
    ]);

    expect(await getHistory("general")).toEqual([message(1), message(2)]);
    expect(redis.lrange).toHaveBeenCalledWith("chatter:history:general", 0, -1);
  });

  it("returns nothing for a room without history", async () => {
    expect(await getHistory("general")).toEqual([]);
  });

  // One bad entry (an older version's shape, a truncated write) must not stop a guest from joining.
  it("skips entries that are not valid messages", async () => {
    redis.lrange.mockResolvedValue([
      JSON.stringify(stored(1)),
      "{not json",
      JSON.stringify({ id: "x", text: "no sender" }),
      JSON.stringify({ ...stored(3), sentAt: "yesterday" }),
      // Written before senders were recorded: it could not be replaced after a ban, so it is not shown at all.
      JSON.stringify(message(5)),
      JSON.stringify(stored(4)),
    ]);

    expect((await getHistory("general")).map((m) => m.id)).toEqual([
      "id-1",
      "id-4",
    ]);
  });

  it("keeps the sender's role, so moderators can be shown as such", async () => {
    redis.lrange.mockResolvedValue([
      JSON.stringify({ ...stored(1), role: "moderator", ipHash: "" }),
    ]);

    expect(await getHistory("general")).toEqual([
      { ...message(1), role: "moderator" },
    ]);
  });

  it("keeps the author's avatar", async () => {
    redis.lrange.mockResolvedValue([
      JSON.stringify({ ...stored(1), avatar: "trans" }),
    ]);

    expect(await getHistory("general")).toEqual([
      { ...message(1), avatar: "trans" },
    ]);
  });

  it("keeps the author's picture, and shows a message whose picture it does not know without one", async () => {
    redis.lrange.mockResolvedValue([
      JSON.stringify({ ...stored(1), picture: "lorelei:abc12345" }),
      JSON.stringify({ ...stored(2), picture: "robot:abc12345" }),
    ]);

    expect(await getHistory("general")).toEqual([
      { ...message(1), picture: "lorelei:abc12345" },
      message(2),
    ]);
  });

  // An avatar is decoration, so one that is missing (an older version) or not known still shows the message.
  it.each([
    ["without one", undefined],
    ["with one it does not know", "robot"],
  ])("gives a message stored %s the plain avatar", async (_label, avatar) => {
    redis.lrange.mockResolvedValue([JSON.stringify({ ...stored(1), avatar })]);

    expect(await getHistory("general")).toEqual([message(1)]);
  });

  it("treats a message stored without a role as a guest's", async () => {
    const { role: _role, ...withoutRole } = stored(1);
    redis.lrange.mockResolvedValue([JSON.stringify(withoutRole)]);

    expect(await getHistory("general")).toEqual([message(1)]);
  });

  it("skips a message with a role it does not know", async () => {
    redis.lrange.mockResolvedValue([
      JSON.stringify({ ...stored(1), role: "overlord" }),
      JSON.stringify(stored(2)),
    ]);

    expect((await getHistory("general")).map((m) => m.id)).toEqual(["id-2"]);
  });

  it("never returns who sent a message", async () => {
    redis.lrange.mockResolvedValue([JSON.stringify(stored(1))]);

    const [first] = await getHistory("general");

    expect(first).toEqual(message(1));
    expect(first).not.toHaveProperty("ipHash");
  });

  it("returns a replaced message as a bare placeholder, in its place", async () => {
    redis.lrange.mockResolvedValue([
      JSON.stringify(stored(1)),
      JSON.stringify(replaced(2)),
      JSON.stringify(stored(3)),
    ]);

    expect(await getHistory("general")).toEqual([
      message(1),
      replaced(2),
      message(3),
    ]);
  });

  it("does not let a placeholder carry the author or the text", async () => {
    redis.lrange.mockResolvedValue([
      JSON.stringify({
        ...replaced(2),
        text: "kept",
        nickname: "Mallory",
        ipHash: "h",
      }),
    ]);

    expect(await getHistory("general")).toEqual([replaced(2)]);
  });

  it("returns a message hidden by reports as a bare placeholder", async () => {
    const hidden = {
      id: "id-2",
      roomSlug: "general",
      sentAt: message(2).sentAt,
      hidden: true as const,
    };
    redis.lrange.mockResolvedValue([
      JSON.stringify({ ...hidden, text: "kept", nickname: "Mallory" }),
    ]);

    expect(await getHistory("general")).toEqual([hidden]);
  });

  it("never returns who reported a message", async () => {
    redis.lrange.mockResolvedValue([
      JSON.stringify({ ...stored(1), reporters: ["hash-a", "hash-b"] }),
    ]);

    const [first] = await getHistory("general");

    expect(first).toEqual(message(1));
    expect(first).not.toHaveProperty("reporters");
  });
});

describe("redactMessagesFrom", () => {
  it("runs one script on the room's list with the banned hashes", async () => {
    redis.eval.mockResolvedValue(["id-1", "id-3"]);

    expect(await redactMessagesFrom("general", ["h1", "h2"])).toEqual([
      "id-1",
      "id-3",
    ]);

    expect(redis.eval).toHaveBeenCalledTimes(1);
    const [script, keys, ...args] = redis.eval.mock.calls[0];
    expect(typeof script).toBe("string");
    expect(keys).toBe(1);
    expect(args).toEqual(["chatter:history:general", "h1", "h2"]);
  });

  // The script rewrites the list in place, so it must also be atomic with new messages arriving.
  it("does the whole job in the script, not in separate commands", async () => {
    await redactMessagesFrom("general", ["h1"]);

    expect(redis.lrange).not.toHaveBeenCalled();
    expect(redis.multi).not.toHaveBeenCalled();
  });

  it("does nothing without hashes", async () => {
    expect(await redactMessagesFrom("general", [])).toEqual([]);
    expect(redis.eval).not.toHaveBeenCalled();
  });

  it("propagates a Redis failure", async () => {
    redis.eval.mockRejectedValue(new Error("redis down"));

    await expect(redactMessagesFrom("general", ["h1"])).rejects.toThrow(
      "redis down",
    );
  });

  it("rejects an unexpected answer instead of trusting it", async () => {
    redis.eval.mockResolvedValue("OK");

    await expect(redactMessagesFrom("general", ["h1"])).rejects.toThrow();
  });
});

describe("reactions in the history", () => {
  const thumbs = [{ emoji: "👍", users: [{ guestId: "g", nickname: "Bob" }] }];

  it("hands out a message's reactions, but not the sender hash", async () => {
    redis.lrange.mockResolvedValue([
      JSON.stringify({ ...stored(1), reactions: thumbs }),
      JSON.stringify(stored(2)),
    ]);

    expect(await getHistory("general")).toEqual([
      { ...message(1), reactions: thumbs },
      message(2),
    ]);
  });

  it("treats reactions in an unexpected shape as none", async () => {
    // What Lua writes for an empty list.
    redis.lrange.mockResolvedValue([
      JSON.stringify({ ...stored(1), reactions: {} }),
    ]);

    expect(await getHistory("general")).toEqual([
      { ...message(1), reactions: [] },
    ]);
  });
});

describe("who came and went, in the history", () => {
  const came = (n: number, roomSlug = "general") => ({
    id: `move-${n}`,
    roomSlug,
    sentAt: message(n, roomSlug).sentAt,
    event: "joined" as const,
    guestId: `guest-${n}`,
    nickname: "Alice",
  });

  beforeEach(() => {
    redis.set.mockReset().mockResolvedValue("OK");
    redis.del.mockReset().mockResolvedValue(1);
  });

  it("is kept in the room's list like a message", async () => {
    redis.eval.mockResolvedValue(1);
    await recordMovement({ ...came(1), ipHash: "hash-1" });
    expect(redis.eval).toHaveBeenCalledWith(
      expect.any(String),
      3,
      "chatter:history:general",
      "chatter:room-activity:general:epoch",
      "chatter:room-activity:general:sequence",
      JSON.stringify({ ...came(1), ipHash: "hash-1" }),
      50,
      3600,
      "0",
      expect.any(String),
    );
  });

  it("is handed out among the messages, without the hash", async () => {
    redis.lrange.mockResolvedValue([
      JSON.stringify(stored(1)),
      JSON.stringify({ ...came(2), ipHash: "hash-2" }),
      JSON.stringify(stored(3)),
    ]);

    expect(await getHistory("general")).toEqual([
      message(1),
      came(2),
      message(3),
    ]);
  });

  it("is skipped once a ban has removed it", async () => {
    redis.lrange.mockResolvedValue([
      JSON.stringify({
        id: "move-1",
        roomSlug: "general",
        sentAt: came(1).sentAt,
        removed: true,
      }),
      JSON.stringify(stored(2)),
    ]);

    expect(await getHistory("general")).toEqual([message(2)]);
  });

  it("is dropped by the ban script, not turned into a placeholder", async () => {
    await redactMessagesFrom("general", ["h1"]);

    const script = redis.eval.mock.calls[0][0] as string;
    expect(script).toContain("message.event");
    expect(script).toContain("removed = true");
  });

  it("marks a guest as away for a while, in a key every node can see", async () => {
    await markAway("general", "guest-1", 30_000);

    expect(redis.set).toHaveBeenCalledWith(
      "chatter:away:general:guest-1",
      "1",
      "PX",
      30_000,
    );
  });

  it("says whether the guest was away, and no longer is", async () => {
    expect(await takeAway("general", "guest-1")).toBe(true);
    expect(redis.del).toHaveBeenCalledWith("chatter:away:general:guest-1");

    redis.del.mockResolvedValue(0);

    expect(await takeAway("general", "guest-1")).toBe(false);
  });

  it("marks an away interval with its own token and consumes only that token", async () => {
    await markAway("general", "guest-1", 30_000, "current-departure");
    expect(redis.set).toHaveBeenCalledWith(
      "chatter:away:general:guest-1",
      "current-departure",
      "PX",
      30_000,
    );
    redis.eval.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    expect(await takeAway("general", "guest-1", "current-departure")).toBe(
      true,
    );
    expect(redis.eval).toHaveBeenCalledWith(
      expect.any(String),
      1,
      "chatter:away:general:guest-1",
      "current-departure",
    );
    expect(await takeAway("general", "guest-1", "old-departure")).toBe(false);
    expect(redis.del).not.toHaveBeenCalled();
  });
});

describe("toggleReaction", () => {
  const who = { guestId: "g", nickname: "Bob" };

  it("runs one script on the room's list and returns the new reactions", async () => {
    const reactions = [{ emoji: "👍", users: [who] }];
    redis.eval.mockResolvedValue(JSON.stringify(reactions));

    expect(await toggleReaction("general", "id-1", "👍", who)).toEqual({
      ok: true,
      reactions,
    });

    expect(redis.eval).toHaveBeenCalledTimes(1);
    const [script, keys, ...args] = redis.eval.mock.calls[0];
    expect(typeof script).toBe("string");
    expect(keys).toBe(1);
    expect(args.slice(0, 5)).toEqual([
      "chatter:history:general",
      "id-1",
      "👍",
      "g",
      "Bob",
    ]);
    expect(redis.lrange).not.toHaveBeenCalled();
  });

  it("returns no reactions once the last one is taken back", async () => {
    redis.eval.mockResolvedValue("[]");

    expect(await toggleReaction("general", "id-1", "👍", who)).toEqual({
      ok: true,
      reactions: [],
    });
  });

  it("says when the message is not in the history", async () => {
    redis.eval.mockResolvedValue(null);

    expect(await toggleReaction("general", "gone", "👍", who)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("says when the message cannot take more reactions", async () => {
    redis.eval.mockResolvedValue("full");

    expect(await toggleReaction("general", "id-1", "👍", who)).toEqual({
      ok: false,
      reason: "full",
    });
  });

  it("says when the message is the guest's own", async () => {
    redis.eval.mockResolvedValue("own");

    expect(await toggleReaction("general", "id-1", "👍", who)).toEqual({
      ok: false,
      reason: "own",
    });
  });

  it("propagates a Redis failure", async () => {
    redis.eval.mockRejectedValue(new Error("redis down"));

    await expect(toggleReaction("general", "id-1", "👍", who)).rejects.toThrow(
      "redis down",
    );
  });
});

describe("reportMessage", () => {
  const reporter = { guestId: "g", ipHash: "hash-r" };
  const options = { hideAt: 3, hideNow: false };
  const answer = {
    count: 1,
    hidden: false,
    added: true,
    text: "hello 1",
    nickname: "Alice",
    guestId: "guest-1",
    ipHash: "hash-1",
  };

  it("runs one script on the room's list and returns what a moderator needs", async () => {
    redis.eval.mockResolvedValue(JSON.stringify(answer));

    expect(await reportMessage("general", "id-1", reporter, options)).toEqual({
      ok: true,
      report: answer,
    });

    expect(redis.eval).toHaveBeenCalledTimes(1);
    const [script, keys, ...args] = redis.eval.mock.calls[0];
    expect(typeof script).toBe("string");
    expect(keys).toBe(1);
    expect(args).toEqual([
      "chatter:history:general",
      "id-1",
      "g",
      "hash-r",
      "3",
      "0",
      "",
    ]);
  });

  it("asks for the message to be hidden at once when told to", async () => {
    redis.eval.mockResolvedValue(JSON.stringify({ ...answer, hidden: true }));

    const result = await reportMessage("general", "id-1", reporter, {
      hideAt: 3,
      hideNow: true,
    });

    expect(result).toMatchObject({ ok: true, report: { hidden: true } });
    expect(redis.eval.mock.calls[0].at(-2)).toBe("1");
  });

  it("says when the message is not in the history, or cannot be reported", async () => {
    redis.eval.mockResolvedValue(null);

    expect(await reportMessage("general", "gone", reporter, options)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("says when the message is the reporter's own", async () => {
    redis.eval.mockResolvedValue("own");

    expect(await reportMessage("general", "id-1", reporter, options)).toEqual({
      ok: false,
      reason: "own",
    });
  });

  it("rejects an unexpected answer instead of trusting it", async () => {
    redis.eval.mockResolvedValue(JSON.stringify({ count: "many" }));

    await expect(
      reportMessage("general", "id-1", reporter, options),
    ).rejects.toThrow();
  });

  it("propagates a Redis failure", async () => {
    redis.eval.mockRejectedValue(new Error("redis down"));

    await expect(
      reportMessage("general", "id-1", reporter, options),
    ).rejects.toThrow("redis down");
  });
});

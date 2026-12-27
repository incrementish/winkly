import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => {
  const strings = new Map<string, string>();
  const inactive = new Set<string>();
  const sets = new Map<string, Map<string, number>>();
  const zset = (key: string) => {
    if (!sets.has(key)) sets.set(key, new Map());
    return sets.get(key)!;
  };
  const sorted = (key: string) =>
    [...zset(key)].sort((x, y) => y[1] - x[1]).map(([member]) => member);
  const api: Record<string, unknown> = {
    strings,
    inactive,
    sets,
    get: async (key: string) => strings.get(key) ?? null,
    exists: async (key: string) => (inactive.has(key) ? 0 : 1),
    set: async (key: string, value: string, ...args: unknown[]) => {
      if (args.includes("NX") && strings.has(key)) return null;
      if (args.includes("XX") && !strings.has(key)) return null;
      strings.set(key, value);
      return "OK";
    },
    eval: async (_script: string, _count: number, key: string) => {
      strings.delete(key);
      return 1;
    },
    zadd: async (key: string, ...args: unknown[]) => {
      const rest = args.filter((arg) => arg !== "NX");
      if (args.includes("NX") && zset(key).has(String(rest[1]))) return 0;
      zset(key).set(String(rest[1]), Number(rest[0]));
      return 1;
    },
    zscore: async (key: string, member: string) =>
      zset(key).get(member)?.toString() ?? null,
    zrem: async (key: string, member: string) => zset(key).delete(member),
    zcard: async (key: string) => zset(key).size,
    zrevrange: async (key: string, start: number, stop: number) =>
      sorted(key).slice(start, stop + 1),
    zremrangebyscore: async (key: string, min: number, max: number) => {
      for (const [member, score] of zset(key))
        if (score >= min && score <= max) zset(key).delete(member);
    },
    zremrangebyrank: async () => 0,
    expire: async () => 1,
  };
  api.multi = () => {
    const calls: (() => Promise<unknown>)[] = [];
    const chain: Record<string, unknown> = {
      exec: async () => {
        const results = [];
        for (const call of calls) results.push([null, await call()]);
        return results;
      },
    };
    for (const name of [
      "set",
      "zadd",
      "zrem",
      "expire",
      "zremrangebyrank",
    ] as const) {
      chain[name] = (...args: unknown[]) => {
        calls.push(() =>
          (api[name] as (...values: unknown[]) => Promise<unknown>)(...args),
        );
        return chain;
      };
    }
    return chain;
  };
  return api;
});

vi.mock("./redis.js", () => ({ redis: store }));

import {
  ensureRetentionCutoff,
  guestContactAction,
  refreshGuestContactTtl,
  type ContactDirectory,
} from "./guestContacts.js";
import { MEMBER_DECLINED_RETRY_MS } from "../../../shared/memberProtocol.mjs";

const ALICE = "11111111-1111-1111-1111-111111111111";
const BOB = "22222222-2222-2222-2222-222222222222";
const MEMBER = `m-${"a".repeat(32)}`;
const info = (nickname: string) => ({
  nickname,
  avatar: null,
  picture: null,
  age: null,
  bio: "",
  interests: [],
  languages: [],
  cityRegion: "",
});
const directory: ContactDirectory = {
  party: async (id) =>
    ({ [ALICE]: info("Alice"), [BOB]: info("Bob"), [MEMBER]: info("Mia") })[id],
};
const run = (actor: string, command: Record<string, unknown>) =>
  guestContactAction(actor, command as never, directory);

beforeEach(() => {
  (store.strings as Map<string, string>).clear();
  (store.sets as Map<string, unknown>).clear();
  (store.inactive as Set<string>).clear();
});

describe("private conversations with guests", () => {
  it("preserves frozen and hidden previews in blocked people", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const start = Date.now();
      await run(ALICE, { action: "introduction", target: BOB, text: "Hello" });
      await run(BOB, { action: "accept", target: ALICE });
      for (let index = 0; index < 7; index += 1) {
        vi.setSystemTime(start + index * 1000);
        await run(ALICE, {
          action: "send",
          target: BOB,
          key: crypto.randomUUID(),
          text: `Message ${index}`,
          retention: index === 5 ? "hour" : "never",
        });
        if (index >= 5)
          await run(BOB, {
            action: "private-chats",
            page: 1,
            cappedUnread: true,
            pauseSaturatedPreviews: true,
          });
      }
      await run(BOB, { action: "block", target: ALICE });
      expect(await run(BOB, { action: "blocked", page: 1 })).toMatchObject({
        people: [{ lastMessage: { text: "Message 5" } }],
      });
      vi.setSystemTime(start + 60 * 60 * 1000 + 5000);
      const expired = await run(BOB, { action: "blocked", page: 1 });
      if (expired.kind !== "blocked")
        throw new Error("Expected blocked people");
      expect(expired.people[0]?.lastMessage).toBeUndefined();
      await run(BOB, { action: "hide-chat", target: ALICE });
      const hidden = await run(BOB, { action: "blocked", page: 1 });
      if (hidden.kind !== "blocked") throw new Error("Expected blocked people");
      expect(hidden.people[0]?.lastMessage).toBeUndefined();
      expect(hidden.people[0]?.lastEvent?.event).toBe("blocked");
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ["guest to guest", ALICE, BOB],
    ["member to guest", MEMBER, ALICE],
    ["guest to member", ALICE, MEMBER],
  ])(
    "tracks bounded sidebar unread counts for %s",
    async (_, sender, recipient) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      try {
        const start = Date.now();
        await run(sender, {
          action: "introduction",
          target: recipient,
          text: "Hello",
        });
        expect(
          await run(recipient, {
            action: "private-chats",
            page: 1,
            cappedUnread: true,
          }),
        ).toMatchObject({ chats: [{ unread: 1 }] });
        const conversation = await run(recipient, {
          action: "conversation",
          target: sender,
          page: 1,
        });
        if (conversation.kind !== "conversation")
          throw new Error("Expected conversation");
        await run(recipient, {
          action: "read",
          target: sender,
          keys: conversation.messages.map(({ key }) => key),
        });
        expect(await run(recipient, { action: "unread" })).toMatchObject({
          count: 0,
        });
        expect(
          await run(recipient, {
            action: "private-chats",
            page: 1,
            cappedUnread: true,
          }),
        ).toMatchObject({ chats: [{ unread: 0 }] });
        await run(recipient, { action: "accept", target: sender });

        const keys: string[] = [];
        for (let index = 0; index < 7; index += 1) {
          vi.setSystemTime(start + index * 6_000);
          const key = crypto.randomUUID();
          keys.push(key);
          await run(sender, {
            action: "send",
            target: recipient,
            key,
            text: `Message ${index}`,
            retention: index === 5 ? "hour" : "never",
          });
          if (index >= 4)
            expect(
              await run(recipient, {
                action: "private-chats",
                page: 1,
                cappedUnread: true,
                pauseSaturatedPreviews: true,
              }),
            ).toMatchObject({
              chats: [
                {
                  unread: Math.min(index + 1, 6),
                  lastMessage: { text: `Message ${Math.min(index, 5)}` },
                },
              ],
            });
        }

        expect(await run(recipient, { action: "unread" })).toMatchObject({
          count: 7,
        });
        expect(
          await run(recipient, { action: "private-chats", page: 1 }),
        ).toMatchObject({
          chats: [{ unread: 7, lastMessage: { text: "Message 6" } }],
        });
        expect(
          await run(recipient, { action: "inbox", page: 1 }),
        ).toMatchObject({
          conversations: [{ unread: 7 }],
        });
        expect(
          await run(sender, {
            action: "private-chats",
            page: 1,
            cappedUnread: true,
          }),
        ).toMatchObject({ chats: [{ unread: 0 }] });
        vi.setSystemTime(start + 60 * 60 * 1000 + 30_000);
        expect(await run(recipient, { action: "unread" })).toMatchObject({
          count: 6,
        });
        const frozen = await run(recipient, {
          action: "private-chats",
          page: 1,
          cappedUnread: true,
          pauseSaturatedPreviews: true,
        });
        if (frozen.kind !== "private-chats") throw new Error("Expected chats");
        expect(frozen.chats[0]?.unread).toBe(6);
        expect(frozen.chats[0]?.lastMessage).toBeUndefined();
        await run(recipient, {
          action: "read",
          target: sender,
          keys: [keys[1]],
        });
        expect(
          await run(recipient, {
            action: "private-chats",
            page: 1,
            cappedUnread: true,
            pauseSaturatedPreviews: true,
          }),
        ).toMatchObject({
          chats: [{ unread: 5, lastMessage: { text: "Message 6" } }],
        });
        await run(recipient, { action: "read", target: sender, keys });
        expect(
          await run(recipient, {
            action: "private-chats",
            page: 1,
            cappedUnread: true,
          }),
        ).toMatchObject({ chats: [{ unread: 0 }] });
        const history = await run(recipient, {
          action: "conversation",
          target: sender,
          page: 1,
        });
        if (history.kind !== "conversation")
          throw new Error("Expected conversation");
        expect(
          history.messages.filter((message) => keys.includes(message.key)),
        ).toHaveLength(6);
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("reports a lock failure rather than hiding a saturated chat", async () => {
    vi.useFakeTimers();
    try {
      const start = Date.now();
      await run(ALICE, {
        action: "introduction",
        target: BOB,
        text: "Hello",
      });
      await run(BOB, { action: "accept", target: ALICE });
      for (let index = 0; index < 6; index += 1) {
        vi.setSystemTime(start + index * 6_000);
        await run(ALICE, {
          action: "send",
          target: BOB,
          key: crypto.randomUUID(),
          text: `Message ${index}`,
        });
      }
      (store.strings as Map<string, string>).set(
        `chatter:gc:l:${ALICE}|${BOB}`,
        "another operation",
      );
      const result = expect(
        run(BOB, {
          action: "private-chats",
          page: 1,
          cappedUnread: true,
          pauseSaturatedPreviews: true,
        }),
      ).rejects.toMatchObject({ message: "unavailable", status: 503 });
      await vi.advanceTimersByTimeAsync(2_100);
      await result;
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ["guest to guest", ALICE, BOB],
    ["member to guest", MEMBER, ALICE],
    ["guest to member", ALICE, MEMBER],
  ])(
    "keeps the sidebar paused through expiry for %s until opened",
    async (_, sender, recipient) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      try {
        const start = Date.now();
        await run(sender, {
          action: "introduction",
          target: recipient,
          text: "Hello",
        });
        await run(recipient, { action: "accept", target: sender });
        for (let index = 0; index < 6; index += 1) {
          vi.setSystemTime(start + index * 6_000);
          await run(sender, {
            action: "send",
            target: recipient,
            key: crypto.randomUUID(),
            text: `Temporary ${index}`,
            retention: "hour",
          });
        }
        const sidebar = {
          action: "private-chats",
          page: 1,
          cappedUnread: true,
          pauseSaturatedPreviews: true,
        };
        expect(await run(recipient, sidebar)).toMatchObject({
          chats: [{ unread: 6, lastMessage: { text: "Temporary 5" } }],
        });
        await run(recipient, { action: "block", target: sender });
        expect(await run(recipient, sidebar)).toMatchObject({ chats: [] });
        await run(recipient, { action: "unblock", target: sender });
        expect(await run(recipient, sidebar)).toMatchObject({
          chats: [{ unread: 6, lastMessage: { text: "Temporary 5" } }],
        });
        vi.setSystemTime(start + 60 * 60 * 1000 + 40_000);
        await run(sender, {
          action: "send",
          target: recipient,
          key: crypto.randomUUID(),
          text: "New message",
          retention: "never",
        });
        expect(await run(recipient, { action: "unread" })).toMatchObject({
          count: 1,
        });
        const frozen = await run(recipient, sidebar);
        if (frozen.kind !== "private-chats") throw new Error("Expected chats");
        expect(frozen.chats[0]?.unread).toBe(6);
        expect(frozen.chats[0]?.lastMessage).toBeUndefined();
        const history = await run(recipient, {
          action: "conversation",
          target: sender,
          page: 1,
        });
        if (history.kind !== "conversation")
          throw new Error("Expected conversation");
        expect(history.messages).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ text: "New message" }),
          ]),
        );
        expect(await run(recipient, sidebar)).toMatchObject({
          chats: [{ unread: 1, lastMessage: { text: "New message" } }],
        });
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("keeps every decline after acceptance without disclosing declines to the sender", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const start = Date.now();
      await run(ALICE, { action: "introduction", target: BOB, text: "Hello" });
      await run(BOB, { action: "decline", target: ALICE });
      vi.setSystemTime(start + MEMBER_DECLINED_RETRY_MS);
      await run(ALICE, {
        action: "introduction",
        target: BOB,
        text: "Hello again",
      });
      await run(BOB, { action: "decline", target: ALICE });
      vi.setSystemTime(start + MEMBER_DECLINED_RETRY_MS + 1000);
      await run(BOB, { action: "reopen", target: ALICE });
      vi.setSystemTime(
        start + MEMBER_DECLINED_RETRY_MS + 2 * 24 * 60 * 60 * 1000,
      );
      expect(
        await run(BOB, { action: "conversation", target: ALICE, page: 1 }),
      ).toMatchObject({
        request: {
          acceptedAt: new Date(
            start + MEMBER_DECLINED_RETRY_MS + 1000,
          ).toISOString(),
        },
        events: [
          {
            event: "declined",
            own: true,
            sentAt: new Date(start).toISOString(),
          },
          {
            event: "declined",
            own: true,
            sentAt: new Date(start + MEMBER_DECLINED_RETRY_MS).toISOString(),
          },
        ],
      });
      expect(
        await run(ALICE, { action: "conversation", target: BOB, page: 1 }),
      ).toMatchObject({ events: [] });
    } finally {
      vi.useRealTimers();
    }
  });

  it("retains a declined request until expiry and permits retry after seven days", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const start = Date.now();
      await run(ALICE, {
        action: "introduction",
        target: BOB,
        text: "Hello",
        retention: "hour",
      });
      const request = await run(BOB, {
        action: "conversation",
        target: ALICE,
        page: 1,
      });
      if (request.kind !== "conversation")
        throw new Error("Expected conversation");
      await run(BOB, {
        action: "read",
        target: ALICE,
        keys: request.messages.map(({ key }) => key),
      });
      await run(BOB, { action: "decline", target: ALICE });
      expect(
        await run(BOB, { action: "conversation", target: ALICE, page: 1 }),
      ).toMatchObject({
        request: { declinedAt: new Date(start).toISOString() },
        messages: [{ text: "Hello", own: false }],
      });
      expect(
        await run(BOB, { action: "private-chats", page: 1 }),
      ).toMatchObject({ chats: [] });
      vi.setSystemTime(start + 60 * 60 * 1000);
      expect(
        await run(BOB, { action: "conversation", target: ALICE, page: 1 }),
      ).toMatchObject({ messages: [] });
      vi.setSystemTime(start + MEMBER_DECLINED_RETRY_MS - 1);
      await expect(
        run(ALICE, { action: "introduction", target: BOB, text: "Retry" }),
      ).rejects.toThrow();
      vi.setSystemTime(start + MEMBER_DECLINED_RETRY_MS);
      await run(ALICE, { action: "introduction", target: BOB, text: "Retry" });
      expect(
        await run(BOB, { action: "conversation", target: ALICE, page: 1 }),
      ).toMatchObject({ messages: [{ text: "Retry", own: false }] });
      expect(await run(BOB, { action: "unread" })).toMatchObject({ count: 1 });
      expect(
        await run(BOB, {
          action: "private-chats",
          page: 1,
          cappedUnread: true,
        }),
      ).toMatchObject({ chats: [{ unread: 1 }] });
    } finally {
      vi.useRealTimers();
    }
  });

  it("includes the latest request, acceptance and live message in chat previews", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const start = Date.now();
      await run(ALICE, {
        action: "introduction",
        target: BOB,
        text: "Hello",
      });
      expect(
        await run(ALICE, { action: "private-chats", page: 1 }),
      ).toMatchObject({
        chats: [{ lastMessage: { text: "Hello", own: true } }],
      });
      expect(
        await run(BOB, { action: "private-chats", page: 1 }),
      ).toMatchObject({
        chats: [{ lastMessage: { text: "Hello", own: false } }],
      });
      vi.setSystemTime(start + 1_000);
      await run(BOB, { action: "accept", target: ALICE });
      expect(
        await run(ALICE, { action: "private-chats", page: 1 }),
      ).toMatchObject({
        chats: [{ lastEvent: { event: "accepted", own: false } }],
      });
      expect(
        await run(BOB, { action: "private-chats", page: 1 }),
      ).toMatchObject({
        chats: [{ lastEvent: { event: "accepted", own: true } }],
      });
      vi.setSystemTime(start + 2_000);
      await run(BOB, {
        action: "send",
        target: ALICE,
        text: "Reply",
        key: crypto.randomUUID(),
        retention: "hour",
      });
      expect(
        await run(ALICE, { action: "private-chats", page: 1 }),
      ).toMatchObject({
        chats: [{ lastMessage: { text: "Reply", own: false } }],
      });
      vi.setSystemTime(start + 2_000 + 60 * 60 * 1000);
      expect(
        await run(ALICE, { action: "private-chats", page: 1 }),
      ).toMatchObject({
        chats: [{ lastMessage: { text: "Hello", own: true } }],
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ["hour", 60 * 60 * 1000],
    ["day", 24 * 60 * 60 * 1000],
    ["week", 7 * 24 * 60 * 60 * 1000],
    ["month", 30 * 24 * 60 * 60 * 1000],
  ])(
    "expires a %s request from when it was sent and prevents a repeat",
    async (retention, duration) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      try {
        const start = Date.now();
        await run(ALICE, {
          action: "introduction",
          target: BOB,
          text: "hello",
          retention,
        });
        vi.setSystemTime(start + duration - 1);
        expect(await run(BOB, { action: "inbox", page: 1 })).toMatchObject({
          requests: [
            {
              message: {
                text: "hello",
                expiresAt: new Date(start + duration).toISOString(),
              },
            },
          ],
        });
        vi.setSystemTime(start + duration);
        expect(await run(BOB, { action: "inbox", page: 1 })).toMatchObject({
          requests: [],
        });
        expect(await run(BOB, { action: "unread" })).toMatchObject({
          count: 0,
        });
        await expect(
          run(BOB, { action: "accept", target: ALICE }),
        ).rejects.toThrow("member_contact_unavailable");
        await expect(
          run(ALICE, { action: "introduction", target: BOB, text: "again" }),
        ).rejects.toThrow("member_contact_unavailable");
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("uses each sender's setting and keeps existing messages unchanged", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const start = Date.now();
      await run(ALICE, {
        action: "introduction",
        target: BOB,
        text: "intro",
        retention: "hour",
      });
      vi.setSystemTime(start + 1000);
      await run(BOB, { action: "accept", target: ALICE });
      await run(ALICE, {
        action: "send",
        target: BOB,
        text: "permanent",
        key: crypto.randomUUID(),
      });
      await run(BOB, {
        action: "send",
        target: ALICE,
        text: "temporary",
        key: crypto.randomUUID(),
        retention: "hour",
      });
      vi.setSystemTime(start + 60 * 60 * 1000);
      expect(
        await run(ALICE, { action: "conversation", target: BOB, page: 1 }),
      ).toMatchObject({
        messages: [
          { text: "permanent", expiresAt: null },
          { text: "temporary" },
        ],
      });
      vi.setSystemTime(start + 60 * 60 * 1000 + 1000);
      expect(
        await run(ALICE, { action: "conversation", target: BOB, page: 1 }),
      ).toMatchObject({
        messages: [{ text: "permanent", expiresAt: null }],
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("hides guest conversations after the guest session ends", async () => {
    await run(ALICE, { action: "introduction", target: MEMBER, text: "hello" });
    (store.inactive as Set<string>).add(`chatter:resume:${ALICE}`);
    expect(await run(MEMBER, { action: "inbox", page: 1 })).toMatchObject({
      requests: [],
    });
    await expect(
      run(MEMBER, { action: "conversation", target: ALICE, page: 1 }),
    ).rejects.toThrow("member_not_found");
  });

  it("preserves only legacy content that was live at rollout", async () => {
    const cutoff = await ensureRetentionCutoff();
    const key = `chatter:gc:c:${ALICE}|${BOB}`;
    (store.strings as Map<string, string>).set(
      key,
      JSON.stringify({
        a: ALICE,
        b: BOB,
        initiator: ALICE,
        state: "accepted",
        introduction: "legacy introduction",
        introducedAt: cutoff - 1000,
        introductionExpiresAt: cutoff + 1000,
        blockedBy: [],
        updatedAt: cutoff,
        reports: [],
        messages: [
          {
            key: "old-live",
            text: "live at rollout",
            sender: ALICE,
            sentAt: cutoff - 1000,
            expiresAt: cutoff + 1000,
            reactions: [],
          },
          {
            key: "old-expired",
            text: "already expired",
            sender: ALICE,
            sentAt: cutoff - 2000,
            expiresAt: cutoff - 1,
            reactions: [],
          },
          {
            key: "new-expired",
            text: "new expired",
            sender: ALICE,
            sentAt: cutoff,
            expiresAt: cutoff + 1000,
            reactions: [],
            retentionVersion: 1,
          },
        ],
      }),
    );
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(cutoff + 2000);
      expect(
        await run(BOB, { action: "conversation", target: ALICE, page: 1 }),
      ).toMatchObject({
        messages: [
          { text: "legacy introduction", expiresAt: null },
          { text: "live at rollout", expiresAt: null },
        ],
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("removes expired guest content while refreshing an active session", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const start = Date.now();
      await run(ALICE, {
        action: "introduction",
        target: BOB,
        text: "request",
        retention: "hour",
      });
      vi.setSystemTime(start + 60 * 60 * 1000);
      await refreshGuestContactTtl(ALICE);
      const raw = (store.strings as Map<string, string>).get(
        `chatter:gc:c:${ALICE}|${BOB}`,
      );
      expect(raw && JSON.parse(raw)).toMatchObject({
        state: "pending",
        introduction: null,
      });
      await expect(
        run(ALICE, { action: "introduction", target: BOB, text: "again" }),
      ).rejects.toThrow("member_contact_unavailable");
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(["block", "report-person"])(
    "removes a favorite on %s and rejects adding it until unlocked",
    async (action) => {
      await run(ALICE, { action: "favorite", target: MEMBER });
      await run(ALICE, {
        action,
        target: MEMBER,
        key: crypto.randomUUID(),
        reason: "spam",
      });
      expect(await run(ALICE, { action: "favorites", page: 1 })).toMatchObject({
        people: [],
      });
      await expect(
        run(ALICE, { action: "favorite", target: MEMBER }),
      ).rejects.toThrow("member_contact_unavailable");
      await run(ALICE, {
        action: action === "block" ? "unblock" : "withdraw-person-report",
        target: MEMBER,
      });
      expect(await run(ALICE, { action: "favorites", page: 1 })).toMatchObject({
        people: [],
      });
      await run(ALICE, { action: "favorite", target: MEMBER });
      expect(await run(ALICE, { action: "favorites", page: 1 })).toMatchObject({
        people: [{ id: MEMBER, favorite: true }],
      });
    },
  );
  it.each([false, true])(
    "preserves reported-message evidence privately after blocking (accepted: %s)",
    async (accepted) => {
      await run(ALICE, {
        action: "introduction",
        target: BOB,
        text: "Reported evidence",
      });
      if (accepted) await run(BOB, { action: "accept", target: ALICE });
      const conversation = await run(BOB, {
        action: "conversation",
        target: ALICE,
        page: 1,
      });
      if (conversation.kind !== "conversation")
        throw new Error("Expected conversation");
      const key = conversation.messages[0].key;
      await run(BOB, {
        action: "report",
        target: ALICE,
        key,
        reason: "spam",
        note: "Private note",
      });
      await run(BOB, {
        action: "report",
        target: ALICE,
        key,
        reason: "spam",
        note: "Retry",
      });
      const evidence = {
        key,
        text: "Reported evidence",
        reason: "spam",
        note: "Private note",
      };
      expect(
        await run(BOB, { action: "conversation", target: ALICE, page: 1 }),
      ).toMatchObject({ reports: [evidence] });
      expect(
        await run(BOB, { action: "profile", target: ALICE }),
      ).toMatchObject({ reports: [evidence] });
      expect(
        await run(ALICE, { action: "conversation", target: BOB, page: 1 }),
      ).toMatchObject({ reports: [] });
      expect(
        await run(ALICE, { action: "profile", target: BOB }),
      ).toMatchObject({ reports: [] });
      await expect(
        run(BOB, { action: "unblock", target: ALICE }),
      ).rejects.toThrow("person_report_active");
      if (!accepted) {
        const strings = store.strings as Map<string, string>;
        const contactKey = `chatter:gc:c:${ALICE}|${BOB}`;
        const raw = strings.get(contactKey);
        if (!raw) throw new Error("Expected stored contact");
        const stored = JSON.parse(raw) as {
          reports: { text?: string; sentAt?: number }[];
        };
        delete stored.reports[0].text;
        delete stored.reports[0].sentAt;
        strings.set(contactKey, JSON.stringify(stored));
        expect(
          await run(BOB, { action: "profile", target: ALICE }),
        ).toMatchObject({
          reports: [
            {
              key,
              text: null,
              sentAt: null,
              reason: "spam",
              note: "Private note",
            },
          ],
        });
      }
      await run(BOB, { action: "withdraw-person-report", target: ALICE });
      expect(
        await run(BOB, { action: "profile", target: ALICE }),
      ).toMatchObject({ profile: { blocked: false }, reports: [] });
    },
  );
  it("preserves locked chat history and keeps report notifications private after withdrawal", async () => {
    await run(ALICE, { action: "introduction", target: BOB, text: "Hello" });
    await run(BOB, { action: "accept", target: ALICE });
    await run(BOB, {
      action: "send",
      target: ALICE,
      text: "Reply",
      key: crypto.randomUUID(),
    });
    await run(ALICE, { action: "block", target: BOB });
    expect(
      await run(ALICE, { action: "conversation", target: BOB, page: 1 }),
    ).toMatchObject({
      profile: { blocked: true },
      messages: [{ text: "Hello" }, { text: "Reply" }],
      events: [{ event: "blocked", own: true }],
      blockedBy: false,
    });
    const key = crypto.randomUUID();
    await run(ALICE, {
      action: "report-person",
      target: BOB,
      key,
      reason: "spam",
    });
    await run(ALICE, {
      action: "report-person",
      target: BOB,
      key,
      reason: "spam",
    });
    const own = await run(ALICE, {
      action: "conversation",
      target: BOB,
      page: 1,
    });
    expect(own).toMatchObject({
      events: [{ event: "reported", own: true }],
    });
    expect(await run(ALICE, { action: "blocked", page: 1 })).toMatchObject({
      people: [
        {
          lastMessage: { text: "Reply", own: false },
          lastEvent: { event: "reported", own: true },
        },
      ],
    });
    const other = await run(BOB, {
      action: "conversation",
      target: ALICE,
      page: 1,
    });
    expect(other).toMatchObject({
      profile: { blocked: false },
      blockedBy: true,
      messages: [{ text: "Hello" }, { text: "Reply" }],
      events: [{ event: "blocked", own: false }],
    });
    if (other.kind !== "conversation") throw new Error("Expected conversation");
    expect(JSON.stringify(other.events)).not.toMatch(
      /report|actor|reason|note/,
    );
    for (const [actor, target] of [
      [ALICE, BOB],
      [BOB, ALICE],
    ]) {
      await expect(
        run(actor, {
          action: "send",
          target,
          text: "Blocked",
          key: crypto.randomUUID(),
        }),
      ).rejects.toThrow("member_contact_unavailable");
    }
    await run(ALICE, { action: "withdraw-person-report", target: BOB });
    expect(
      await run(ALICE, { action: "conversation", target: BOB, page: 1 }),
    ).toMatchObject({
      profile: { blocked: false, contact: "accepted" },
      events: [{ event: "reported" }, { event: "report-withdrawn", own: true }],
    });
    expect(
      await run(BOB, { action: "conversation", target: ALICE, page: 1 }),
    ).toMatchObject({
      blockedBy: false,
      events: [{ event: "blocked" }, { event: "unblocked", own: false }],
    });
    expect(
      await run(ALICE, { action: "private-chats", page: 1 }),
    ).toMatchObject({
      chats: [{ lastEvent: { event: "report-withdrawn", own: true } }],
    });
    const otherChats = await run(BOB, { action: "private-chats", page: 1 });
    expect(otherChats).toMatchObject({
      chats: [{ lastEvent: { event: "unblocked", own: false } }],
    });
    expect(JSON.stringify(otherChats)).not.toMatch(/report-withdrawn|reported/);
    await run(ALICE, {
      action: "send",
      target: BOB,
      text: "Unlocked",
      key: crypto.randomUUID(),
    });
  });

  it("combines reporting with the current block without losing earlier episodes or reciprocal actions", async () => {
    await run(ALICE, { action: "block", target: BOB });
    await run(ALICE, { action: "unblock", target: BOB });
    await run(ALICE, { action: "block", target: BOB });
    await run(BOB, { action: "block", target: ALICE });
    await run(ALICE, {
      action: "report-person",
      target: BOB,
      key: crypto.randomUUID(),
      reason: "spam",
    });
    expect(
      await run(ALICE, { action: "conversation", target: BOB, page: 1 }),
    ).toMatchObject({
      events: [
        { event: "blocked", own: true },
        { event: "unblocked", own: true },
        { event: "blocked", own: false },
        { event: "reported", own: true },
      ],
    });
    expect(
      await run(BOB, { action: "conversation", target: ALICE, page: 1 }),
    ).toMatchObject({
      events: [
        { event: "blocked", own: false },
        { event: "unblocked", own: false },
        { event: "blocked", own: true },
        { event: "blocked", own: false },
      ],
    });
  });

  it("keeps a reciprocal block locked when only one person unblocks", async () => {
    await run(ALICE, { action: "block", target: BOB });
    await run(BOB, { action: "block", target: ALICE });
    await run(ALICE, { action: "unblock", target: BOB });
    expect(
      await run(ALICE, { action: "conversation", target: BOB, page: 1 }),
    ).toMatchObject({
      profile: { blocked: false },
      blockedBy: true,
      events: [
        { event: "blocked", own: true },
        { event: "blocked", own: false },
        { event: "unblocked", own: true },
      ],
    });
  });

  it("expires event visibility with the chat's 24-hour window without lifting a block", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const now = Date.now();
      await run(ALICE, { action: "block", target: BOB });
      vi.setSystemTime(now + 24 * 60 * 60 * 1000 - 1);
      expect(
        await run(ALICE, { action: "conversation", target: BOB, page: 1 }),
      ).toMatchObject({ events: [{ event: "blocked" }] });
      vi.setSystemTime(now + 24 * 60 * 60 * 1000);
      expect(
        await run(ALICE, { action: "conversation", target: BOB, page: 1 }),
      ).toMatchObject({ profile: { blocked: true }, events: [] });
    } finally {
      vi.useRealTimers();
    }
  });
  it("hides a chat only for its owner until a new message, without deleting history", async () => {
    await run(ALICE, { action: "introduction", target: BOB, text: "hello" });
    expect(
      await run(ALICE, { action: "private-chats", page: 1 }),
    ).toMatchObject({
      chats: [{ profile: { id: BOB, pendingIntroduction: "hello" } }],
    });
    expect(await run(BOB, { action: "private-chats", page: 1 })).toMatchObject({
      chats: [{ profile: { id: ALICE, contact: "incoming" } }],
    });
    await run(ALICE, { action: "hide-chat", target: BOB });
    await run(BOB, { action: "accept", target: ALICE });
    expect(
      await run(ALICE, { action: "private-chats", page: 1 }),
    ).toMatchObject({ chats: [] });
    expect(await run(BOB, { action: "private-chats", page: 1 })).toMatchObject({
      chats: [{ profile: { id: ALICE } }],
    });
    expect(
      await run(ALICE, { action: "conversation", target: BOB, page: 1 }),
    ).toMatchObject({
      messages: [{ text: "hello" }],
    });
    expect(
      await run(ALICE, { action: "private-chats", page: 1 }),
    ).toMatchObject({ chats: [] });
    await run(BOB, {
      action: "send",
      target: ALICE,
      text: "reply",
      key: crypto.randomUUID(),
    });
    expect(
      await run(ALICE, { action: "private-chats", page: 1 }),
    ).toMatchObject({ chats: [{ profile: { id: BOB } }] });
    expect(
      await run(ALICE, { action: "conversation", target: BOB, page: 1 }),
    ).toMatchObject({
      messages: [{ text: "hello" }, { text: "reply" }],
    });
    await run(ALICE, { action: "hide-chat", target: BOB });
    const key = crypto.randomUUID();
    await run(ALICE, { action: "send", target: BOB, text: "new", key });
    expect(
      await run(ALICE, { action: "private-chats", page: 1 }),
    ).toMatchObject({
      chats: [{ profile: { id: BOB } }],
    });
    await run(ALICE, { action: "hide-chat", target: BOB });
    await run(ALICE, { action: "send", target: BOB, text: "new", key });
    expect(
      await run(ALICE, { action: "private-chats", page: 1 }),
    ).toMatchObject({ chats: [] });
  });
  it("needs an introduction to be accepted before more is sent", async () => {
    await run(ALICE, { action: "introduction", target: BOB, text: "hi" });
    await expect(
      run(ALICE, {
        action: "send",
        target: BOB,
        text: "x",
        key: crypto.randomUUID(),
      }),
    ).rejects.toThrow("member_contact_unavailable");

    const inbox = await run(BOB, { action: "inbox", page: 1 });
    expect(inbox).toMatchObject({
      kind: "inbox",
      requests: [{ profile: { id: ALICE, contact: "incoming" } }],
    });
    expect(await run(BOB, { action: "unread" })).toMatchObject({ count: 1 });

    await run(BOB, { action: "accept", target: ALICE });
    await run(ALICE, {
      action: "send",
      target: BOB,
      text: "more",
      key: crypto.randomUUID(),
    });
    const conversation = await run(BOB, {
      action: "conversation",
      target: ALICE,
      page: 1,
    });
    expect(conversation).toMatchObject({
      kind: "conversation",
      messages: [{ text: "hi" }, { text: "more", own: false }],
    });
    expect(await run(BOB, { action: "inbox", page: 1 })).toMatchObject({
      conversations: [{ id: ALICE, unread: 1 }],
    });
    if (conversation.kind !== "conversation")
      throw new Error("Expected conversation");
    await run(BOB, {
      action: "read",
      target: ALICE,
      keys: conversation.messages.map(({ key }) => key),
    });
    expect(await run(BOB, { action: "inbox", page: 1 })).toMatchObject({
      conversations: [{ id: ALICE, unread: 0 }],
    });
  });

  it("works between a guest and a member", async () => {
    await run(MEMBER, { action: "introduction", target: ALICE, text: "hello" });
    expect(await run(ALICE, { action: "unread" })).toMatchObject({ count: 1 });
    await run(ALICE, { action: "accept", target: MEMBER });
    expect(
      await run(MEMBER, { action: "profile", target: ALICE }),
    ).toMatchObject({ profile: { contact: "accepted", favoritable: false } });
  });

  it("stops everything when blocked, and lists the block", async () => {
    await run(ALICE, { action: "introduction", target: BOB, text: "hi" });
    await run(BOB, { action: "block", target: ALICE });
    await expect(run(BOB, { action: "accept", target: ALICE })).rejects.toThrow(
      "member_contact_unavailable",
    );
    expect(await run(BOB, { action: "inbox", page: 1 })).toMatchObject({
      requests: [],
    });
    expect(await run(BOB, { action: "blocked", page: 1 })).toMatchObject({
      people: [{ profile: { id: ALICE, blocked: true } }],
    });
    await expect(
      run(ALICE, { action: "introduction", target: BOB, text: "again" }),
    ).rejects.toThrow("member_contact_unavailable");
    await run(BOB, { action: "unblock", target: ALICE });
    expect(await run(BOB, { action: "profile", target: ALICE })).toMatchObject({
      profile: { blocked: false },
    });
  });

  it("refuses people nobody knows", async () => {
    await expect(
      run(ALICE, {
        action: "introduction",
        target: "33333333-3333-3333-3333-333333333333",
        text: "hi",
      }),
    ).rejects.toThrow("member_not_found");
  });
});

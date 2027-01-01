import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MEMBER_DAY_MS,
  MEMBER_DECLINED_RETRY_MS,
  MEMBER_INTRODUCTION_QUOTA,
} from "../../../shared/memberProtocol.mjs";
import { createMemberSimulation } from "./memberSimulation";

const person = {
  guestId: "fake-ada",
  nickname: "Ada",
  avatar: "female" as const,
};
let simulation: ReturnType<typeof createMemberSimulation>;
let target: string;
afterEach(() => vi.useRealTimers());
beforeEach(() => {
  simulation = createMemberSimulation(
    { guestId: "admin", nickname: "Admin" },
    "Test bio",
  );
  simulation.setPeople([
    person,
    { guestId: `m-${"a".repeat(32)}`, nickname: "Real member" },
  ]);
  target = simulation.people[0].id;
});

describe("isolated member simulation", () => {
  it("seeds varied, chronological histories without expiring moderation events", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-01T12:00:00.000Z"));
    const ids = Array.from({ length: 20 }, (_, index) => `fake-seed-${index}`);
    simulation.setPeople(
      ids.map((guestId, index) => ({ guestId, nickname: `Person ${index}` })),
    );
    const now = Date.now();
    simulation.applyPreset("all", ids, "Hello", "Reply");

    const conversation = async (index: number) => {
      const target = simulation.targetFor(ids[index])!;
      const result = await simulation.request({
        action: "conversation",
        target,
        page: 1,
      });
      if (result.kind !== "conversation") throw new Error("Expected chat");
      return result;
    };

    const recent = await conversation(4);
    if (!recent.request?.acceptedAt) throw new Error("Expected acceptance");
    const sentAt = Date.parse(recent.request.sentAt);
    const acceptedAt = Date.parse(recent.request.acceptedAt);
    expect(acceptedAt - sentAt).toBe(MEMBER_DAY_MS);
    expect(now - sentAt).toBeGreaterThanOrEqual(2 * MEMBER_DAY_MS);
    expect(
      recent.messages.every((message) => Date.parse(message.sentAt) <= now),
    ).toBe(true);
    expect(Date.parse(recent.messages[1].sentAt)).toBeGreaterThan(acceptedAt);
    expect(recent.messages.map((message) => message.sentAt)).toEqual(
      recent.messages.map((message) => message.sentAt).sort(),
    );

    const older = await conversation(6);
    expect(
      now - Date.parse(older.messages.at(-1)!.sentAt),
    ).toBeGreaterThanOrEqual(14 * MEMBER_DAY_MS);
    const history = await conversation(17);
    expect(history.events).toHaveLength(4);
    expect(
      history.events!.every(
        (event) => Date.parse(event.sentAt) > now - MEMBER_DAY_MS,
      ),
    ).toBe(true);
    expect(Date.parse(history.events![0].sentAt)).toBeGreaterThan(
      Date.parse(history.messages.at(-1)!.sentAt),
    );
  });

  it("caps sidebar unread counts without losing simulated messages", async () => {
    const request = simulation.request;
    await request({ action: "introduction", target, text: "Hello" });
    simulation.trigger("accept", target, "");
    for (let index = 0; index < 7; index += 1) {
      simulation.trigger("receive-message", target, `Reply ${index}`);
      if (index >= 4)
        expect(
          await request({
            action: "private-chats",
            page: 1,
            cappedUnread: true,
            pauseSaturatedPreviews: true,
          }),
        ).toMatchObject({
          chats: [
            {
              unread: Math.min(index + 1, 6),
              lastMessage: { text: `Reply ${Math.min(index, 5)}` },
            },
          ],
        });
    }

    expect(await request({ action: "unread" })).toMatchObject({ count: 7 });
    expect(await request({ action: "private-chats", page: 1 })).toMatchObject({
      chats: [{ unread: 7, lastMessage: { text: "Reply 6" } }],
    });
    const conversation = await request({
      action: "conversation",
      target,
      page: 1,
    });
    if (conversation.kind !== "conversation")
      throw new Error("Expected conversation");
    const received = conversation.messages.filter((message) => !message.own);
    expect(received).toHaveLength(7);
    await request({
      action: "read",
      target,
      keys: received.map((message) => message.key),
    });
    expect(
      await request({
        action: "private-chats",
        page: 1,
        cappedUnread: true,
        pauseSaturatedPreviews: true,
      }),
    ).toMatchObject({
      chats: [{ unread: 0, lastMessage: { text: "Reply 6" } }],
    });
  });

  it("keeps a saturated badge after expiry until the conversation is opened", async () => {
    const request = simulation.request;
    await request({ action: "introduction", target, text: "Hello" });
    simulation.trigger("accept", target, "");
    for (let index = 0; index < 6; index += 1)
      simulation.trigger("receive-message", target, `Reply ${index}`);
    const sidebar = {
      action: "private-chats",
      page: 1,
      cappedUnread: true,
      pauseSaturatedPreviews: true,
    } as const;
    expect(await request(sidebar)).toMatchObject({
      chats: [{ unread: 6, lastMessage: { text: "Reply 5" } }],
    });

    simulation.trigger("expire", target, "");
    simulation.trigger("receive-message", target, "After expiry");
    const frozen = await request(sidebar);
    if (frozen.kind !== "private-chats") throw new Error("Expected chats");
    expect(frozen.chats[0]?.unread).toBe(6);
    expect(frozen.chats[0]?.lastMessage).toBeUndefined();
    expect(await request({ action: "unread" })).toMatchObject({ count: 1 });

    await request({ action: "conversation", target, page: 1 });
    expect(await request(sidebar)).toMatchObject({
      chats: [{ unread: 1, lastMessage: { text: "After expiry" } }],
    });
  });

  it("lists the latest live message and falls back when it expires", async () => {
    vi.useFakeTimers();
    try {
      await simulation.request({
        action: "introduction",
        target,
        text: "Hello",
      });
      simulation.trigger("accept", target, "");
      await simulation.request({
        action: "send",
        target,
        key: crypto.randomUUID(),
        text: "Temporary",
        retention: "hour",
      });
      expect(
        await simulation.request({ action: "private-chats", page: 1 }),
      ).toMatchObject({
        chats: [{ lastMessage: { text: "Temporary", own: true } }],
      });
      vi.advanceTimersByTime(60 * 60 * 1000);
      expect(
        await simulation.request({ action: "private-chats", page: 1 }),
      ).toMatchObject({
        chats: [{ lastMessage: { text: "Hello", own: true } }],
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps a removed private chat hidden until a new message without losing its history", async () => {
    const request = simulation.request;
    await request({ action: "introduction", target, text: "Hello" });
    expect(await request({ action: "private-chats", page: 1 })).toMatchObject({
      chats: [{ profile: { id: target, pendingIntroduction: "Hello" } }],
    });
    await request({ action: "hide-chat", target });
    simulation.trigger("accept", target, "");
    await request({ action: "conversation", target, page: 1 });
    expect(await request({ action: "private-chats", page: 1 })).toMatchObject({
      chats: [],
    });
    simulation.trigger("receive-message", target, "A reply");
    expect(await request({ action: "private-chats", page: 1 })).toMatchObject({
      chats: [{ profile: { id: target } }],
    });
    expect(
      await request({ action: "conversation", target, page: 1 }),
    ).toMatchObject({
      messages: [{ text: "Hello" }, { text: "A reply" }],
    });
  });
  it("lists only the people in the room as here, while still knowing people who left", () => {
    simulation.setPeople([{ ...person, role: "member" }]);
    expect(simulation.here.map((peer) => peer.nickname)).toEqual(["Ada"]);
    simulation.setPeople(
      [{ guestId: "fake-new", nickname: "New", role: "member" }],
      [{ ...person, role: "member" }],
    );
    expect(simulation.here.map((peer) => peer.nickname)).toEqual(["New"]);
    expect(simulation.people.map((peer) => peer.nickname).sort()).toEqual([
      "Ada",
      "New",
    ]);
  });

  it("favorites guests like members and resets favorites with the simulation", async () => {
    simulation.setPeople([
      { ...person, role: "member" },
      { guestId: "fake-guest", nickname: "Guest", role: "guest" },
    ]);
    const guest = simulation.people.find((peer) => peer.nickname === "Guest")!;
    await simulation.request({ action: "favorite", target: guest.id });
    await simulation.request({ action: "favorite", target });
    expect(
      await simulation.request({ action: "favorites", page: 1 }),
    ).toMatchObject({
      people: expect.arrayContaining([
        expect.objectContaining({ id: target, favorite: true }),
        expect.objectContaining({ id: guest.id, favorite: true }),
      ]),
    });
    simulation.reset();
    expect(
      await simulation.request({ action: "favorites", page: 1 }),
    ).toMatchObject({ people: [] });
  });
  it("retains favorites but clears other simulated data on leaving Test lab", async () => {
    simulation.setPeople([
      { ...person, role: "member" },
      { guestId: "fake-other", nickname: "Other", role: "member" },
    ]);
    const other = simulation.people.find((peer) => peer.nickname === "Other")!;
    await simulation.request({ action: "favorite", target });
    await simulation.request({
      action: "introduction",
      target: other.id,
      text: "Hello",
    });
    simulation.trigger("accept", other.id, "");
    await simulation.request({ action: "block", target: other.id });
    simulation.leaveTestLab();
    expect(
      await simulation.request({ action: "favorites", page: 1 }),
    ).toMatchObject({
      people: [{ id: target, favorite: true, blocked: false, contact: "none" }],
    });
    expect(
      await simulation.request({ action: "conversation", target, page: 1 }),
    ).toMatchObject({
      messages: [],
    });
    expect(simulation.people).toHaveLength(1);
    simulation.reset();
    expect(
      await simulation.request({ action: "favorites", page: 1 }),
    ).toMatchObject({ people: [] });
  });
  it.each(["block", "report-person"] as const)(
    "removes favorites on %s and allows favoriting again only after unlocking",
    async (action) => {
      await simulation.request({ action: "favorite", target });
      await simulation.request(
        action === "block"
          ? { action, target }
          : { action, target, key: crypto.randomUUID(), reason: "spam" },
      );
      expect(
        await simulation.request({ action: "favorites", page: 1 }),
      ).toMatchObject({
        people: [],
      });
      await expect(
        simulation.request({ action: "favorite", target }),
      ).rejects.toThrow("member_contact_unavailable");
      await simulation.request({
        action: action === "block" ? "unblock" : "withdraw-person-report",
        target,
      });
      expect(
        await simulation.request({ action: "favorites", page: 1 }),
      ).toMatchObject({
        people: [],
      });
      await simulation.request({ action: "favorite", target });
      expect(
        await simulation.request({ action: "favorites", page: 1 }),
      ).toMatchObject({
        people: [{ id: target, favorite: true }],
      });
    },
  );
  it("does not create consent by blocking and unblocking someone without a request", async () => {
    const request = simulation.request;
    await request({ action: "block", target });
    await expect(
      request({ action: "introduction", target, text: "Hello" }),
    ).rejects.toThrow("member_contact_unavailable");
    expect(() =>
      simulation.trigger("receive-introduction", target, "Hello"),
    ).toThrow("member_contact_unavailable");
    simulation.trigger("block", target, "");
    await request({ action: "unblock", target });
    expect(await request({ action: "profile", target })).toMatchObject({
      profile: { blocked: false, contact: "unavailable", canReopen: false },
    });
    await expect(
      request({ action: "introduction", target, text: "Hello" }),
    ).rejects.toThrow("member_contact_unavailable");
    simulation.trigger("unblock", target, "");
    expect(await request({ action: "profile", target })).toMatchObject({
      profile: { blocked: false, contact: "none", canReopen: false },
    });
    await expect(request({ action: "reopen", target })).rejects.toThrow(
      "member_contact_unavailable",
    );
    await expect(
      request({
        action: "send",
        target,
        text: "Hello",
        key: crypto.randomUUID(),
      }),
    ).rejects.toThrow("member_contact_unavailable");
    await request({ action: "introduction", target, text: "Hello" });
    expect(await request({ action: "profile", target })).toMatchObject({
      profile: { pendingIntroduction: "Hello" },
    });
  });

  it("preserves a genuine declined request through blocking and unblocking", async () => {
    simulation.trigger("receive-introduction", target, "Hello");
    await simulation.request({ action: "decline", target });
    await simulation.request({ action: "block", target });
    await simulation.request({ action: "unblock", target });
    expect(
      await simulation.request({ action: "profile", target }),
    ).toMatchObject({
      profile: { contact: "unavailable", canReopen: true },
    });
    await simulation.request({ action: "reopen", target });
    expect(
      await simulation.request({ action: "profile", target }),
    ).toMatchObject({
      profile: { contact: "accepted" },
    });
  });

  it("opens conversations before consent without allowing follow-up messages", async () => {
    const request = simulation.request;
    expect(
      await request({ action: "conversation", target, page: 1 }),
    ).toMatchObject({
      kind: "conversation",
      profile: { contact: "none" },
      messages: [],
      nextPage: false,
    });
    await request({ action: "introduction", target, text: "Hello!" });
    expect(
      await request({ action: "conversation", target, page: 1 }),
    ).toMatchObject({
      profile: { pendingIntroduction: "Hello!" },
      messages: [{ own: true, text: "Hello!" }],
      nextPage: false,
    });
    expect(
      await request({ action: "conversation", target, page: 2 }),
    ).toMatchObject({
      messages: [],
    });
    await expect(
      request({
        action: "send",
        target,
        text: "Follow-up",
        key: crypto.randomUUID(),
      }),
    ).rejects.toThrow("member_contact_unavailable");
    simulation.trigger("accept", target, "");
    expect(
      await request({ action: "conversation", target, page: 1 }),
    ).toMatchObject({
      profile: { contact: "accepted" },
    });
    simulation.trigger("block", target, "");
    expect(
      await request({ action: "conversation", target, page: 1 }),
    ).toMatchObject({
      blockedBy: true,
      events: [{ event: "blocked", own: false }],
    });
  });

  it("shows incoming requests in their conversation and keeps declined contacts unavailable", async () => {
    simulation.trigger("receive-introduction", target, "A received request.");
    expect(
      await simulation.request({ action: "conversation", target, page: 1 }),
    ).toMatchObject({
      profile: { contact: "incoming" },
      messages: [{ own: false, text: "A received request." }],
    });

    await simulation.request({ action: "decline", target });
    expect(
      await simulation.request({ action: "conversation", target, page: 1 }),
    ).toMatchObject({
      profile: { contact: "unavailable" },
      request: { declinedAt: expect.any(String) },
      messages: [{ own: false, text: "A received request." }],
    });
  });

  it("permits another request exactly seven days after a decline", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const start = Date.now();
      await simulation.request({
        action: "introduction",
        target,
        text: "Hello",
      });
      simulation.trigger("decline", target, "");
      vi.setSystemTime(start + MEMBER_DECLINED_RETRY_MS - 1);
      await expect(
        simulation.request({ action: "introduction", target, text: "Retry" }),
      ).rejects.toThrow("member_contact_unavailable");
      vi.setSystemTime(start + MEMBER_DECLINED_RETRY_MS);
      await simulation.request({
        action: "introduction",
        target,
        text: "Retry",
      });
      expect(
        await simulation.request({ action: "conversation", target, page: 1 }),
      ).toMatchObject({
        profile: { contact: "unavailable", pendingIntroduction: "Retry" },
        messages: [{ text: "Retry", own: true }],
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps a report reason private to the simulated block and expires its details without lifting the block", async () => {
    simulation.trigger("receive-introduction", target, "A received message.");
    const inbox = await simulation.request({ action: "inbox", page: 1 });
    if (inbox.kind !== "inbox") throw new Error("Expected inbox");
    const key = inbox.requests[0].message.key;
    await simulation.request({
      action: "report",
      target,
      key,
      reason: "spam",
      note: "Unwanted advertising.",
    });
    await simulation.request({
      action: "report",
      target,
      key,
      reason: "spam",
      note: "Unwanted advertising.",
    });
    expect(
      await simulation.request({ action: "inbox", page: 1 }),
    ).toMatchObject({ requests: [], conversations: [] });
    expect(await simulation.request({ action: "unread" })).toMatchObject({
      count: 0,
    });
    expect(
      await simulation.request({ action: "blocked", page: 1 }),
    ).toMatchObject({
      people: [
        {
          profile: { id: target, blocked: true },
          report: { reason: "spam", note: "Unwanted advertising." },
        },
      ],
    });
    const clock = vi
      .spyOn(Date, "now")
      .mockReturnValue(Date.now() + 30 * MEMBER_DAY_MS);
    try {
      expect(
        await simulation.request({ action: "blocked", page: 1 }),
      ).toMatchObject({
        people: [{ profile: { blocked: true }, report: null }],
      });
    } finally {
      clock.mockRestore();
    }
  });
  it("keeps introductions single-use, applies recipient consent, and preserves consent through expiry and blocking", async () => {
    const request = simulation.request;
    await request({
      action: "introduction",
      target,
      text: "We both enjoy hiking.",
      retention: "day",
    });
    expect(await request({ action: "profile", target })).toMatchObject({
      profile: { pendingIntroduction: "We both enjoy hiking." },
    });
    await expect(
      request({
        action: "introduction",
        target,
        text: "Another introduction.",
      }),
    ).rejects.toThrow("member_contact_unavailable");
    const inbox = await request({ action: "inbox", page: 1 });
    expect(inbox).toMatchObject({ requests: [], conversations: [] });
    await expect(
      request({
        action: "send",
        target,
        key: crypto.randomUUID(),
        text: "Not accepted.",
      }),
    ).rejects.toThrow("member_contact_unavailable");
    simulation.trigger("accept", target, "");
    expect(await request({ action: "profile", target })).toMatchObject({
      profile: { pendingIntroduction: null, contact: "accepted" },
    });
    const accepted = await request({ action: "conversation", target, page: 1 });
    expect(accepted.kind).toBe("conversation");
    if (accepted.kind !== "conversation")
      throw new Error("Expected conversation");
    const expiresAt = accepted.messages[0].expiresAt;
    if (!expiresAt) throw new Error("Expected accepted introduction expiry");
    expect(Date.parse(expiresAt) - accepted.now).toBeLessThanOrEqual(
      MEMBER_DAY_MS,
    );
    const key = crypto.randomUUID();
    await request({
      action: "send",
      target,
      key,
      text: "An accepted message.",
    });
    await request({
      action: "send",
      target,
      key,
      text: "An accepted message.",
    });
    simulation.trigger("receive-message", target, "A reply.");
    expect(await request({ action: "unread" })).toMatchObject({ count: 1 });
    expect(await request({ action: "private-chats", page: 1 })).toMatchObject({
      chats: [{ unread: 1 }],
    });
    const conversation = await request({
      action: "conversation",
      target,
      page: 1,
    });
    expect(conversation).toMatchObject({
      messages: [{ own: true }, { own: true }, { own: false }],
    });
    if (conversation.kind !== "conversation")
      throw new Error("Expected conversation");
    const received = conversation.messages.find((item) => !item.own);
    if (!received) throw new Error("Expected received message");
    await request({ action: "read", target, keys: [received.key] });
    expect(await request({ action: "private-chats", page: 1 })).toMatchObject({
      chats: [{ unread: 0 }],
    });
    simulation.trigger("receive-message", target, "Another reply.");
    expect(await request({ action: "private-chats", page: 1 })).toMatchObject({
      chats: [{ unread: 1 }],
    });
    simulation.trigger("expire", target, "");
    expect(await request({ action: "private-chats", page: 1 })).toMatchObject({
      chats: [{ unread: 0 }],
    });
    expect(
      await request({ action: "conversation", target, page: 1 }),
    ).toMatchObject({ messages: [] });
    expect(await request({ action: "profile", target })).toMatchObject({
      profile: { contact: "accepted" },
    });
    simulation.trigger("block", target, "");
    expect(
      await request({ action: "conversation", target, page: 1 }),
    ).toMatchObject({ blockedBy: true });
    expect(await request({ action: "inbox", page: 1 })).toMatchObject({
      conversations: [],
    });
    simulation.trigger("unblock", target, "");
    await request({
      action: "send",
      target,
      key: crypto.randomUUID(),
      text: "Still accepted.",
    });
  });

  it.each(["decline", "block"] as const)(
    "removes the pending preview when the recipient chooses %s",
    async (scenario) => {
      await simulation.request({
        action: "introduction",
        target,
        text: "A pending request.",
      });
      simulation.trigger(scenario, target, "");
      expect(
        await simulation.request({ action: "profile", target }),
      ).toMatchObject({
        profile: { pendingIntroduction: null, contact: "unavailable" },
      });
    },
  );

  it("supports incoming requests, declined-contact reopening, and a clean reset", async () => {
    simulation.trigger(
      "receive-introduction",
      target,
      "What is your favorite trail?",
    );
    simulation.trigger("expire", target, "");
    expect(
      await simulation.request({ action: "profile", target }),
    ).toMatchObject({
      profile: { pendingIntroduction: null, contact: "incoming" },
    });
    expect(await simulation.request({ action: "unread" })).toMatchObject({
      count: 1,
    });
    expect(
      await simulation.request({ action: "inbox", page: 1 }),
    ).toMatchObject({
      requests: [{ message: { expiresAt: null } }],
    });
    await simulation.request({ action: "decline", target });
    expect(
      await simulation.request({ action: "profile", target }),
    ).toMatchObject({
      profile: { canReopen: true, contact: "unavailable" },
    });
    await simulation.request({ action: "reopen", target });
    await simulation.request({ action: "block", target });
    await expect(
      simulation.request({
        action: "send",
        target,
        key: crypto.randomUUID(),
        text: "Blocked.",
      }),
    ).rejects.toThrow("member_contact_unavailable");
    await simulation.request({ action: "unblock", target });
    await simulation.request({
      action: "save-profile",
      bio: "Edited simulation",
      interests: ["Hiking"],
      languages: ["English"],
      cityRegion: "Test city",
    });
    simulation.reset();
    expect(
      await simulation.request({ action: "profile", target: "self" }),
    ).toMatchObject({
      profile: { bio: "Test bio" },
    });
    expect(
      await simulation.request({ action: "profile", target }),
    ).toMatchObject({ profile: { contact: "none" } });
    expect(
      await simulation.request({ action: "conversation", target, page: 1 }),
    ).toMatchObject({ events: [] });
  });

  it("rejects real targets and invalid message lengths, and retains the rolling introduction quota after decline", async () => {
    expect(simulation.targetFor(person.guestId)).toBe(target);
    expect(simulation.targetFor(`m-${"a".repeat(32)}`)).toBeNull();
    await expect(
      simulation.request({ action: "profile", target: `m-${"a".repeat(32)}` }),
    ).rejects.toThrow("member_not_found");
    await expect(
      simulation.request({
        action: "introduction",
        target,
        text: "x".repeat(501),
      }),
    ).rejects.toThrow("invalid_request");
    simulation.setPeople(
      Array.from({ length: MEMBER_INTRODUCTION_QUOTA + 1 }, (_, index) => ({
        guestId: `fake-${index}`,
        nickname: `Fake ${index}`,
      })),
    );
    for (const peer of simulation.people.slice(0, MEMBER_INTRODUCTION_QUOTA)) {
      await simulation.request({
        action: "introduction",
        target: peer.id,
        text: "A personalized introduction.",
      });
      simulation.trigger("decline", peer.id, "");
    }
    await expect(
      simulation.request({
        action: "introduction",
        target: simulation.people[MEMBER_INTRODUCTION_QUOTA].id,
        text: "Over the limit.",
      }),
    ).rejects.toThrow("member_introduction_limit");
    simulation.trigger("reopen", target, "");
    await simulation.request({
      action: "send",
      target,
      key: crypto.randomUUID(),
      text: "Allowed again.",
    });
    const controller = new AbortController();
    controller.abort();
    await expect(
      simulation.request({ action: "profile", target }, controller.signal),
    ).rejects.toThrow();
  });
});

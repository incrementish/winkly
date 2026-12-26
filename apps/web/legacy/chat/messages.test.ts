import { describe, expect, it } from "vitest";

import { parseMessage } from "./messages";

describe("message history", () => {
  it("keeps a test-room message's non-moderator styling", () => {
    expect(
      parseMessage({
        id: "1",
        roomSlug: "admin-lab",
        guestId: "mod-1",
        nickname: "Admin",
        role: "moderator",
        moderatorStyle: false,
        text: "Hello",
        sentAt: "2026-01-01T00:00:00.000Z",
      }),
    ).toMatchObject({ role: "moderator", moderatorStyle: false });
  });
  it("preserves member roles and captured mention identities", () => {
    const mentions = [
      { guestId: "guest-bob", nickname: "Bob", role: "member", avatar: "male" },
    ];
    expect(
      parseMessage({
        id: "1",
        roomSlug: "general",
        guestId: "m-alice",
        nickname: "Alice",
        role: "member",
        avatar: "other",
        text: "@Bob",
        sentAt: "2026-01-01T00:00:00.000Z",
        mentions,
      }),
    ).toMatchObject({ role: "member", mentions });
  });

  it("keeps an empty snapshot and strips it from hidden placeholders", () => {
    const message = {
      id: "1",
      roomSlug: "general",
      guestId: "guest-alice",
      nickname: "Alice",
      text: "@Bob",
      sentAt: "2026-01-01T00:00:00.000Z",
      mentions: [],
    };
    expect(parseMessage(message)?.mentions).toEqual([]);
    expect(
      parseMessage({ ...message, hidden: true })?.mentions,
    ).toBeUndefined();
  });
});

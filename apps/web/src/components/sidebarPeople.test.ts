import { describe, expect, it } from "vitest";

import type { MemberProfile } from "../../../../shared/memberProtocol.mjs";
import { sidebarPeople } from "./sidebarPeople";

const profile = (id: string, nickname: string): MemberProfile => ({
  id,
  nickname,
  avatar: null,
  picture: null,
  age: null,
  bio: "",
  interests: [],
  languages: [],
  cityRegion: "",
  owner: false,
  blocked: false,
  favorite: false,
  favoritable: true,
  canReopen: false,
  pendingIntroduction: null,
  contact: "none",
});

describe("sidebarPeople", () => {
  it("merges relationships by stable ID, not nickname", () => {
    const ada = profile("m-ada", "Ada");
    const other = profile("m-other", "Ada");
    const rows = sidebarPeople({
      members: [{ guestId: ada.id, nickname: "Ada", role: "member" }],
      threads: [],
      chats: [{ profile: ada, activityAt: "2026-01-01T00:00:00Z" }],
      favorites: [ada, other],
      blocked: [{ profile: ada, report: null }],
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      person: { guestId: ada.id },
      inRoom: true,
      chat: { profile: ada },
      favorite: false,
      blocked: true,
    });
    expect(rows[1]).toMatchObject({
      person: { guestId: other.id },
      inRoom: false,
      favorite: true,
    });
  });

  it("uses blocked chat profiles and reports even before the blocked list refreshes", () => {
    const blocked = { ...profile("m-blocked", "Blocked"), blocked: true };
    const reported = profile("m-reported", "Reported");
    const rows = sidebarPeople({
      members: [],
      threads: [],
      chats: [{ profile: blocked, activityAt: "2026-01-01T00:00:00Z" }],
      favorites: [blocked, reported],
      blocked: [],
      reports: [{ target: reported.id, nickname: reported.nickname }],
    });
    expect(rows).toMatchObject([
      { person: { guestId: blocked.id }, blocked: true, favorite: false },
      { person: { guestId: reported.id }, blocked: true, favorite: false },
    ]);
  });

  it("maps simulated account IDs to their room IDs", () => {
    const member = { guestId: "fake-ada", nickname: "Ada" };
    const ada = profile("m-simulated", "Ada");
    expect(
      sidebarPeople({
        members: [member],
        threads: [],
        chats: [],
        favorites: [ada],
        blocked: [],
        simulationPerson: (id) => (id === ada.id ? member : undefined),
      }),
    ).toMatchObject([
      { person: { guestId: member.guestId }, inRoom: true, favorite: true },
    ]);
  });

  it("keeps live-only blocked people visible after they leave without creating chats", () => {
    const person = {
      guestId: "guest-ada",
      nickname: "Ada",
      role: "guest" as const,
      avatar: "other" as const,
    };
    const rows = sidebarPeople({
      members: [],
      threads: [],
      chats: [],
      favorites: [],
      blocked: [],
      blockedPeople: [person],
    });
    expect(rows).toMatchObject([{ person, inRoom: false }]);
    expect(rows[0].thread).toBeUndefined();
  });
});

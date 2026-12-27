import { describe, expect, it } from "vitest";

import {
  clearSession,
  loadDirect,
  loadSession,
  rememberConnection,
  rememberProfile,
  renewSavedSessionToken,
  saveDirect,
  saveModerator,
  saveSession,
} from "./session";
import { readTabDraft, writeTabDraft } from "./tabDraft";

const SESSION = "chatter.session";
const DIRECT = "chatter.direct";

const ids = (count: number) =>
  Array.from({ length: count }, (_, index) => `guest-${index + 1}`);
const stored = (key: string) =>
  JSON.parse(sessionStorage.getItem(key) ?? "null");

describe("the open conversation", () => {
  it("is saved with the conversations and read back", () => {
    saveSession({ nickname: "Alice" });
    saveDirect({ threads: [], blockedIds: [], openGuestId: "guest-bob" });

    expect(loadDirect().openGuestId).toBe("guest-bob");
  });

  it("is absent when none was open", () => {
    saveSession({ nickname: "Alice" });
    saveDirect({ threads: [], blockedIds: [] });

    expect(loadDirect()).not.toHaveProperty("openGuestId");
  });

  it.each([
    ["a number", 7],
    ["empty", ""],
    ["a list", ["x"]],
    ["null", null],
  ])("is not read back when it is %s", (_label, value) => {
    sessionStorage.setItem(
      DIRECT,
      JSON.stringify({ threads: [], blockedIds: [], openGuestId: value }),
    );

    expect(loadDirect()).not.toHaveProperty("openGuestId");
  });
});

describe("the saved session", () => {
  const put = (value: unknown) =>
    sessionStorage.setItem(SESSION, JSON.stringify(value));

  it("is nothing when there is nothing, or what is saved is not an object", () => {
    expect(loadSession()).toBeNull();

    sessionStorage.setItem(SESSION, "not json");
    expect(loadSession()).toBeNull();

    put("Alice");
    expect(loadSession()).toBeNull();
  });

  it("needs a nickname", () => {
    put({ nickname: "" });
    expect(loadSession()).toBeNull();

    put({ nickname: 3 });
    expect(loadSession()).toBeNull();
  });

  it("is refused when the token is not text", () => {
    put({ nickname: "Ada", token: 5 });

    expect(loadSession()).toBeNull();
  });

  it("reads a token that is text", () => {
    put({ nickname: "Ada", token: "signed" });

    expect(loadSession()).toEqual({ nickname: "Ada", token: "signed" });
  });

  it("renews the tab token without discarding drafts or reviving a guest", () => {
    saveSession({ nickname: "Ada", token: "old" });
    writeTabDraft("general", "unfinished message");

    renewSavedSessionToken("new");

    expect(loadSession()?.token).toBe("new");
    expect(readTabDraft("general")).toBe("unfinished message");
    saveSession({ nickname: "Guest" });
    renewSavedSessionToken("new");
    expect(loadSession()).toEqual({ nickname: "Guest" });
  });

  it.each([
    ["without a secret", { guestId: "guest-old" }],
    ["without an id", { secret: "old-secret" }],
    ["with an empty id", { guestId: "", secret: "old-secret" }],
    ["with an empty secret", { guestId: "guest-old", secret: "" }],
    ["with numbers", { guestId: 1, secret: 2 }],
    ["that is not an object", "guest-old"],
    ["that is null", null],
  ])("does not read what was saved to resume %s", (_label, resume) => {
    put({ nickname: "Alice", resume });

    expect(loadSession()).toEqual({ nickname: "Alice" });
  });

  it("reads what was saved to resume", () => {
    const resume = { guestId: "guest-old", secret: "old-secret" };
    put({ nickname: "Alice", resume });

    expect(loadSession()?.resume).toEqual(resume);
  });

  it("keeps only the latest 20 ids when it reads", () => {
    put({ nickname: "Alice", guestIds: ids(25) });

    expect(loadSession()?.guestIds).toEqual(ids(25).slice(-20));
  });

  it("keeps only the latest 20 ids when it saves", () => {
    saveSession({ nickname: "Alice", guestIds: ids(25) });

    expect(stored(SESSION).guestIds).toEqual(ids(25).slice(-20));
  });

  it("leaves out ids that are empty or not text", () => {
    put({ nickname: "Alice", guestIds: ["guest-1", "", 7, null, "guest-2"] });

    expect(loadSession()?.guestIds).toEqual(["guest-1", "guest-2"]);
  });

  it("has no ids when none are left", () => {
    put({ nickname: "Alice", guestIds: ["", 7] });

    expect(loadSession()).toEqual({ nickname: "Alice" });
  });

  it("ignores an avatar nobody knows", () => {
    put({ nickname: "Alice", avatar: "wizard" });

    expect(loadSession()).toEqual({ nickname: "Alice" });
  });

  it("reads an avatar that is known", () => {
    put({ nickname: "Alice", avatar: "female" });

    expect(loadSession()?.avatar).toBe("female");
  });
});

describe("remembering a new connection", () => {
  const resume = { guestId: "guest-2", secret: "secret-2" };

  it("adds the ids and the new secret to what was saved", () => {
    saveSession({ nickname: "Alice", guestIds: ["guest-1"] });

    rememberConnection({ guestIds: ["guest-1", "guest-2"], resume });

    expect(loadSession()).toEqual({
      nickname: "Alice",
      guestIds: ["guest-1", "guest-2"],
      resume,
    });
  });

  it("keeps the secret it had when there is no new one", () => {
    const before = { guestId: "guest-1", secret: "secret-1" };
    saveSession({ nickname: "Alice", guestIds: ["guest-1"], resume: before });

    rememberConnection({ guestIds: ["guest-1"], resume: null });

    expect(loadSession()?.resume).toEqual(before);
  });

  it("does nothing when no session is saved, so a forgotten one stays forgotten", () => {
    rememberConnection({ guestIds: ["guest-1"], resume });

    expect(sessionStorage.getItem(SESSION)).toBeNull();
  });

  it("does nothing when there are no ids yet", () => {
    saveSession({ nickname: "Alice" });

    rememberConnection({ guestIds: [], resume });

    expect(loadSession()).toEqual({ nickname: "Alice" });
  });
});

describe("the saved conversations", () => {
  it("are not saved when no session is", () => {
    saveDirect({ threads: [], blockedIds: ["guest-bob"] });

    expect(sessionStorage.getItem(DIRECT)).toBeNull();
  });

  it("keep at most 100 blocked ids when they are read", () => {
    sessionStorage.setItem(
      DIRECT,
      JSON.stringify({ threads: [], blockedIds: ids(120) }),
    );

    expect(loadDirect().blockedIds).toEqual(ids(120).slice(0, 100));
  });

  it("leave out blocked ids that are empty or not text", () => {
    sessionStorage.setItem(
      DIRECT,
      JSON.stringify({ threads: [], blockedIds: ["guest-1", "", 7, null] }),
    );

    expect(loadDirect().blockedIds).toEqual(["guest-1"]);
  });

  it("restores only valid blocked person snapshots belonging to blocked IDs", () => {
    sessionStorage.setItem(
      DIRECT,
      JSON.stringify({
        threads: [],
        blockedIds: ["member-1"],
        blockedPeople: [
          { guestId: "member-1", nickname: "Ada", role: "member" },
          { guestId: "other", nickname: "Other", role: "guest" },
          { guestId: "", nickname: "Invalid" },
        ],
      }),
    );
    expect(loadDirect().blockedPeople).toMatchObject([
      { guestId: "member-1", nickname: "Ada", role: "member" },
    ]);
  });

  it("are empty when what is saved is damaged", () => {
    sessionStorage.setItem(DIRECT, "not json");

    expect(loadDirect()).toEqual({ threads: [], blockedIds: [] });
  });

  it("go when the session is cleared", () => {
    saveSession({ nickname: "Alice" });
    saveDirect({ threads: [], blockedIds: ["guest-bob"] });

    clearSession();

    expect(sessionStorage.getItem(SESSION)).toBeNull();
    expect(sessionStorage.getItem(DIRECT)).toBeNull();
  });
});

describe("the age in the saved session", () => {
  it("is read back when it is a valid age, and left out otherwise", () => {
    sessionStorage.setItem(
      SESSION,
      JSON.stringify({ nickname: "Alice", age: 27 }),
    );
    expect(loadSession()).toMatchObject({ age: 27 });

    for (const age of [12, 121, 20.5, "27", null]) {
      sessionStorage.setItem(
        SESSION,
        JSON.stringify({ nickname: "Alice", age }),
      );
      expect(loadSession()).not.toHaveProperty("age");
    }
  });
});

describe("remembering a changed profile", () => {
  it("replaces the name, avatar and age and keeps the rest", () => {
    saveSession({
      nickname: "Alice",
      avatar: "male",
      age: 30,
      guestIds: ["guest-1"],
      resume: { guestId: "guest-1", secret: "s" },
    });

    rememberProfile({ nickname: "Alicia", avatar: "female", age: 31 });

    expect(stored(SESSION)).toEqual({
      nickname: "Alicia",
      avatar: "female",
      age: 31,
      guestIds: ["guest-1"],
      resume: { guestId: "guest-1", secret: "s" },
    });
  });

  it("drops what the guest took back, and does not keep the plain avatar", () => {
    saveSession({ nickname: "Alice", avatar: "male", age: 30 });

    rememberProfile({ nickname: "Alice", avatar: "other" });

    expect(stored(SESSION)).toEqual({ nickname: "Alice" });
  });

  it("does nothing when no session is saved, so it cannot bring one back", () => {
    rememberProfile({ nickname: "Alice", age: 30 });

    expect(sessionStorage.getItem(SESSION)).toBeNull();
  });

  it("leaves a moderator's alone: the name is their account's", () => {
    saveSession({ nickname: "Ada Mod", token: "signed" });

    rememberProfile({ nickname: "Somebody", age: 30 });

    expect(stored(SESSION)).toEqual({ nickname: "Ada Mod", token: "signed" });
  });
});

describe("a moderator who is signed in in the browser", () => {
  it("is what a tab with nothing of its own is signed in as", () => {
    saveModerator({ nickname: "Ada Mod", token: "signed" });

    expect(loadSession()).toEqual({ nickname: "Ada Mod", token: "signed" });
    expect(sessionStorage.getItem(SESSION)).toBeNull();
  });

  it("does not replace what the tab has of its own", () => {
    saveModerator({ nickname: "Ada Mod", token: "signed" });
    saveSession({ nickname: "Alice" });

    expect(loadSession()).toEqual({ nickname: "Alice" });
  });

  it("is forgotten with the session", () => {
    saveModerator({ nickname: "Ada Mod", token: "signed" });

    clearSession();

    expect(loadSession()).toBeNull();
  });

  it("can clear this tab without signing the moderator out of other tabs", () => {
    saveModerator({ nickname: "Ada Mod", token: "signed" });
    saveSession({ nickname: "Ada Mod", token: "signed" });

    clearSession({ keepModerator: true });

    expect(sessionStorage.getItem(SESSION)).toBeNull();
    expect(loadSession()).toEqual({ nickname: "Ada Mod", token: "signed" });
  });

  it.each([
    ["nothing readable", "{"],
    ["no token", JSON.stringify({ nickname: "Ada Mod" })],
    ["no name", JSON.stringify({ token: "signed" })],
    ["an empty token", JSON.stringify({ nickname: "Ada Mod", token: "" })],
  ])("is nobody when what was kept has %s", (_label, value) => {
    localStorage.setItem("chatter.moderator", value);

    expect(loadSession()).toBeNull();
  });

  it("keeps the connection ids and the secret in the tab", () => {
    saveModerator({ nickname: "Ada Mod", token: "signed" });

    rememberConnection({ guestIds: ["guest-1"], resume: null });

    expect(stored(SESSION)).toEqual({
      nickname: "Ada Mod",
      token: "signed",
      guestIds: ["guest-1"],
    });
    expect(JSON.parse(localStorage.getItem("chatter.moderator") ?? "")).toEqual(
      { nickname: "Ada Mod", token: "signed" },
    );
  });
});

describe("the cookie of a moderator who is signed in in the browser", () => {
  it("brings a tab in when its local storage is not shared with the others", () => {
    saveModerator({ nickname: "Ada Mod", token: "signed" });
    localStorage.clear();

    expect(loadSession()).toEqual({ nickname: "Ada Mod", token: "signed" });
  });

  it("is forgotten with the session", () => {
    saveModerator({ nickname: "Ada Mod", token: "signed" });
    localStorage.clear();

    clearSession();

    expect(loadSession()).toBeNull();
    expect(document.cookie).not.toContain("chatter.moderator");
  });

  it("is nobody when it holds something else", () => {
    document.cookie = `chatter.moderator=${encodeURIComponent("{")}; Path=/`;

    expect(loadSession()).toBeNull();
  });
});

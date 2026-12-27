// What is kept in this tab so that reloading the page puts a guest back where they were. It lives in session storage:
// it is per tab (two windows can be two different guests) and gone when the tab is closed.
import { AVATARS, PLAIN_AVATAR, type Avatar } from "./chat/avatar";
import {
  parsePartner,
  parseThreads,
  type DirectThread,
  type Partner,
} from "./chat/direct";
import { parsePicture } from "./chat/picture";
import type { Resume } from "./chat/socket";
import { KEY as ACCOUNT_KEY } from "./account";
import { ageFromBirthDate, parseAge } from "./profile";
import { clearTabDrafts } from "./tabDraft";

const KEY = "chatter.session";
const MODERATOR_KEY = "chatter.moderator";
const DIRECT_KEY = "chatter.direct";
const MAX_BLOCKED = 100;
// Only the latest are kept: each reload or reconnect adds one, and old messages fall out of the history anyway.
export const MAX_GUEST_IDS = 20;

export interface SavedSession {
  nickname: string;
  // Present for a moderator: the signed token the server gave them, never their email or password.
  token?: string;
  // Only when the guest chose one.
  avatar?: Avatar;
  // The picture the guest chose (see chat/picture.ts).
  picture?: string;
  // Only when the guest said how old they are.
  age?: number;
  birthDate?: string;
  // The ids the server gave this guest on earlier connections. A reload is a new connection with a new id, and these
  // are how what they wrote before is still shown as theirs.
  guestIds?: string[];
  // What the server needs to hand the same guest id to the next connection: the id and the secret of the last one.
  resume?: Resume;
}

function isResume(value: unknown): value is Resume {
  if (typeof value !== "object" || value === null) return false;

  const { guestId, secret } = value as Record<string, unknown>;

  return (
    typeof guestId === "string" &&
    guestId !== "" &&
    typeof secret === "string" &&
    secret !== ""
  );
}

// A moderator's sign-in is kept for the whole browser, so that a new tab is signed in too: in local storage and in a
// cookie, which is what a browser shares between its tabs even where storage is kept apart (as in an embedded browser). The
// token is the signed one the server gave (it stops working by itself), never an email or a password. Only the name and
// token are kept: what else a tab remembers (its connection ids and secret) is its own.
const COOKIE_MAX_AGE_SECONDS = 8 * 60 * 60;

function cookieAttributes(maxAge: number) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";

  return `; Path=/; Max-Age=${maxAge}; SameSite=Strict${secure}`;
}

export function saveModerator(moderator: { nickname: string; token: string }) {
  const value = JSON.stringify(moderator);

  try {
    localStorage.setItem(MODERATOR_KEY, value);
  } catch {
    // See saveSession.
  }

  try {
    document.cookie = `${MODERATOR_KEY}=${encodeURIComponent(value)}${cookieAttributes(COOKIE_MAX_AGE_SECONDS)}`;
  } catch {
    // Cookies can be switched off.
  }
}

// Told when another tab signed out: the account or the moderator was removed from the storage the tabs share.
// The browser raises this event in the other tabs only.
export function onSignedOutElsewhere(listener: () => void): () => void {
  const handle = (event: StorageEvent) => {
    const removed =
      event.key === null ||
      ((event.key === ACCOUNT_KEY || event.key === MODERATOR_KEY) &&
        event.newValue === null);

    if (removed) listener();
  };

  window.addEventListener("storage", handle);
  return () => window.removeEventListener("storage", handle);
}

function readModerator(raw: string | null): SavedSession | null {
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    const { nickname, token } = (value ?? {}) as Record<string, unknown>;

    return typeof nickname === "string" &&
      nickname &&
      typeof token === "string" &&
      token
      ? { nickname, token }
      : null;
  } catch {
    return null;
  }
}

export function loadModerator(): SavedSession | null {
  let stored: string | null = null;
  let cookie: string | null = null;

  try {
    stored = localStorage.getItem(MODERATOR_KEY);
  } catch {
    // See saveSession.
  }

  try {
    const found = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith(`${MODERATOR_KEY}=`));

    cookie = found
      ? decodeURIComponent(found.slice(MODERATOR_KEY.length + 1))
      : null;
  } catch {
    // Cookies can be switched off, or hold something that is not ours to read.
  }

  return readModerator(stored) ?? readModerator(cookie);
}

// What this tab kept, or else the moderator who is signed in in the browser.
export function loadSession(): SavedSession | null {
  return loadTabSession() ?? loadModerator();
}

function loadTabSession(): SavedSession | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "null");

    if (typeof value !== "object" || value === null) return null;

    const {
      nickname,
      token,
      avatar,
      picture,
      age,
      birthDate,
      guestIds,
      resume,
    } = value as Record<string, unknown>;

    if (typeof nickname !== "string" || !nickname) return null;
    if (token !== undefined && typeof token !== "string") return null;

    const ids = Array.isArray(guestIds)
      ? guestIds.filter(
          (id): id is string => typeof id === "string" && id !== "",
        )
      : [];
    const resumable = isResume(resume) ? resume : undefined;

    return {
      nickname,
      ...(token === undefined ? {} : { token }),
      ...(AVATARS.find((known) => known === avatar)
        ? { avatar: avatar as Avatar }
        : {}),
      ...(parsePicture(picture) === undefined
        ? {}
        : { picture: parsePicture(picture) }),
      ...(parseAge(age) === undefined ? {} : { age: parseAge(age) }),
      ...(ageFromBirthDate(birthDate) === undefined
        ? {}
        : { birthDate: birthDate as string, age: ageFromBirthDate(birthDate) }),
      ...(ids.length > 0 ? { guestIds: ids.slice(-MAX_GUEST_IDS) } : {}),
      ...(resumable ? { resume: resumable } : {}),
    };
  } catch {
    return null;
  }
}

export function saveSession(session: SavedSession): void {
  if (loadTabSession()?.token !== session.token) clearTabDrafts();
  try {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({
        ...session,
        ...(session.guestIds
          ? { guestIds: session.guestIds.slice(-MAX_GUEST_IDS) }
          : {}),
      }),
    );
  } catch {
    // Storage can be full or switched off; the chat works the same, it just cannot be resumed.
  }
}

export function renewSavedSessionToken(token: string): void {
  const saved = loadTabSession();
  if (!saved?.token) return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...saved, token }));
  } catch {
    throw new Error("Unable to save the renewed session");
  }
}

// A new connection has a new id and a new secret, which must be remembered too. Does nothing when no session is
// saved, so it cannot bring one back after it was forgotten.
export function rememberConnection(update: {
  guestIds: string[];
  resume: Resume | null;
}): void {
  const saved = loadSession();

  if (!saved || update.guestIds.length === 0) return;

  saveSession({
    ...saved,
    guestIds: update.guestIds,
    ...(update.resume ? { resume: update.resume } : {}),
  });
}

// The guest changed who they are shown as, so a reload must bring them back as that. Does nothing for a moderator
// (their name is their account's) or when no session is saved.
export function rememberProfile(profile: {
  nickname: string;
  avatar?: Avatar;
  picture?: string;
  age?: number;
  birthDate?: string;
}): void {
  const saved = loadSession();

  if (!saved || saved.token) return;

  const {
    avatar: _avatar,
    picture: _picture,
    age: _age,
    birthDate: _birthDate,
    ...rest
  } = saved;

  saveSession({
    ...rest,
    nickname: profile.nickname,
    ...(profile.avatar && profile.avatar !== PLAIN_AVATAR
      ? { avatar: profile.avatar }
      : {}),
    ...(profile.picture ? { picture: profile.picture } : {}),
    ...(profile.age === undefined ? {} : { age: profile.age }),
    ...(profile.birthDate === undefined
      ? {}
      : { birthDate: profile.birthDate }),
  });
}

export function clearSession({ keepModerator = false } = {}): void {
  clearTabDrafts();
  try {
    sessionStorage.removeItem(KEY);
    sessionStorage.removeItem(DIRECT_KEY);
    if (!keepModerator) {
      localStorage.removeItem(MODERATOR_KEY);
      document.cookie = `${MODERATOR_KEY}=${cookieAttributes(0)}`;
    }
  } catch {
    // See saveSession.
  }
}

// What the guest had open, kept for a reload: private conversations live only in the page, so without this a reload
// would empty them.
export interface SavedDirect {
  threads: DirectThread[];
  blockedIds: string[];
  blockedPeople?: Partner[];
  // The conversation that was open.
  openGuestId?: string;
}

export function loadDirect(): SavedDirect {
  try {
    const value: unknown = JSON.parse(
      sessionStorage.getItem(DIRECT_KEY) ?? "null",
    );
    const { threads, blockedIds, blockedPeople, openGuestId } = (value ??
      {}) as Record<string, unknown>;

    return {
      threads: parseThreads(threads),
      blockedIds: Array.isArray(blockedIds)
        ? blockedIds
            .filter((id): id is string => typeof id === "string" && id !== "")
            .slice(0, MAX_BLOCKED)
        : [],
      ...(Array.isArray(blockedPeople)
        ? {
            blockedPeople: blockedPeople
              .map(parsePartner)
              .filter(
                (person): person is Partner =>
                  person !== undefined &&
                  Array.isArray(blockedIds) &&
                  blockedIds.slice(0, MAX_BLOCKED).includes(person.guestId),
              )
              .slice(0, MAX_BLOCKED),
          }
        : {}),
      ...(typeof openGuestId === "string" && openGuestId !== ""
        ? { openGuestId }
        : {}),
    };
  } catch {
    return { threads: [], blockedIds: [] };
  }
}

// Only while a session is saved, so it cannot bring conversations back after the connection ended for good.
export function saveDirect(direct: SavedDirect): void {
  if (!loadSession()) return;

  try {
    sessionStorage.setItem(DIRECT_KEY, JSON.stringify(direct));
  } catch {
    // See saveSession.
  }
}

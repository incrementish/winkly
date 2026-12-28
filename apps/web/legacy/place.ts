import { matchPath } from "react-router";

const PREFIX = "/rooms/";

// Administrative rooms keep their server identity separate from their public URL.
const ROOM_PATHS = new Map([["admin-lab", "/rooms/admin/testing-room"]]);

export const LOBBY_PATH = "/";

export function overviewRoomSlug(
  pathname: string,
  state: unknown,
): string | null {
  if (
    pathname !== LOBBY_PATH ||
    !state ||
    typeof state !== "object" ||
    !("overviewRoom" in state) ||
    typeof state.overviewRoom !== "string" ||
    !state.overviewRoom
  )
    return null;
  return state.overviewRoom;
}

export const TERMS_PATH = "/terms";
export const PRIVACY_PATH = "/privacy";

// How the site is built and where the data goes.
export const ABOUT_PATH = "/about";

// Where a provider sends the browser back to, through the chat-server (see accounts.ts there).
export const AUTH_CALLBACK_PATH = "/auth/callback";

// The pages of the site that are not the chat, by the address they have.
export type SitePage = "terms" | "privacy" | "about";

const PAGE_PATHS: Record<SitePage, string> = {
  terms: TERMS_PATH,
  privacy: PRIVACY_PATH,
  about: ABOUT_PATH,
};

// The page an address is, or null for the lobby, a room and anything else.
export function pageFromPath(pathname: string): SitePage | null {
  for (const page of Object.keys(PAGE_PATHS) as SitePage[]) {
    if (matchPath(PAGE_PATHS[page], pathname)) return page;
  }

  return null;
}

export const roomPath = (slug: string) =>
  ROOM_PATHS.get(slug) ?? `${PREFIX}${encodeURIComponent(slug)}`;

// The room an address points at, or null for the lobby and anything else.
export function slugFromPath(pathname: string): string | null {
  const specialRoom = Array.from(ROOM_PATHS).find(
    ([, path]) => path === pathname,
  );
  if (specialRoom) return specialRoom[0];
  return matchPath(`${PREFIX}:slug`, pathname)?.params.slug ?? null;
}

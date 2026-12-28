import { useCallback, useEffect, useRef, useState } from "react";

import { SIDEBAR_UNREAD_EXACT_LIMIT } from "../../../shared/memberProtocol.mjs";
import type { RoomActivityRequest, RoomActivityResult } from "./chat/useChat";

type Summary = {
  cursor: string | null;
  unread: number;
  lastActivityAt?: string;
};
const STORAGE_PREFIX = "chatter.roomUnread:";

function storageKey(identity: string) {
  return `${STORAGE_PREFIX}${encodeURIComponent(identity)}`;
}

function loadPausedRooms(identity: string): Record<string, Summary> {
  const raw = sessionStorage.getItem(storageKey(identity));
  if (raw === null) return {};
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    throw new Error("Invalid paused room summaries");
  return Object.fromEntries(
    Object.entries(parsed).map(([slug, value]: [string, unknown]) => {
      if (
        !value ||
        typeof value !== "object" ||
        !("cursor" in value) ||
        (value.cursor !== null && typeof value.cursor !== "string")
      )
        throw new Error("Invalid paused room summary");
      return [
        slug,
        { cursor: value.cursor, unread: SIDEBAR_UNREAD_EXACT_LIMIT + 1 },
      ];
    }),
  );
}

export function useRoomUnread(
  identity: string | null,
  connected: boolean,
  slugs: readonly string[],
  cursors: Record<string, string | null | undefined>,
  request: (rooms: RoomActivityRequest[]) => Promise<RoomActivityResult>,
  roomCheckpoint?: { roomSlug: string; cursor: string | null } | null,
) {
  const latest = useRef({ identity, slugs, cursors, roomCheckpoint });
  latest.current = { identity, slugs, cursors, roomCheckpoint };
  const refreshRef = useRef<() => void>(() => {});
  const watched = JSON.stringify(slugs.map((slug) => [slug, cursors[slug]]));
  const [state, setState] = useState<{
    identity: string | null;
    rooms: Record<string, Summary>;
    error: string | null;
  }>({ identity: null, rooms: {}, error: null });
  const stateRef = useRef(state);
  stateRef.current = state;
  const observations = useRef<Record<string, number>>({});
  const inFlight = useRef<Set<string> | null>(null);
  const storageLoaded = useRef<string | null>(null);
  const [resumeRevision, setResumeRevision] = useState(0);
  const [storageError, setStorageError] = useState<string | null>(null);
  const resumeRoom = useCallback((slug: string) => {
    const current = stateRef.current;
    const summary = current.rooms[slug];
    observations.current[slug] = (observations.current[slug] ?? 0) + 1;
    if (
      current.identity !== latest.current.identity ||
      !summary ||
      summary.unread <= SIDEBAR_UNREAD_EXACT_LIMIT
    ) {
      if (inFlight.current?.has(slug))
        setResumeRevision((revision) => revision + 1);
      return;
    }
    const rooms = { ...current.rooms };
    delete rooms[slug];
    stateRef.current = { ...current, rooms };
    setState((previous) => {
      if (
        previous.identity !== current.identity ||
        previous.rooms[slug] !== summary
      )
        return previous;
      const next = { ...previous.rooms };
      delete next[slug];
      return { ...previous, rooms: next };
    });
    setResumeRevision((revision) => revision + 1);
  }, []);

  useEffect(() => {
    storageLoaded.current = null;
    if (!identity) {
      setStorageError(null);
      return;
    }
    try {
      const rooms = loadPausedRooms(identity);
      const next = { identity, rooms, error: null };
      storageLoaded.current = identity;
      stateRef.current = next;
      setState(next);
      setStorageError(null);
    } catch {
      setStorageError("room_history_unavailable");
    }
  }, [identity]);

  useEffect(() => {
    if (
      !identity ||
      state.identity !== identity ||
      storageLoaded.current !== identity
    )
      return;
    try {
      const paused = Object.fromEntries(
        Object.entries(state.rooms)
          .filter(([, summary]) => summary.unread > SIDEBAR_UNREAD_EXACT_LIMIT)
          .map(([slug, summary]) => [slug, { cursor: summary.cursor }]),
      );
      if (Object.keys(paused).length)
        sessionStorage.setItem(storageKey(identity), JSON.stringify(paused));
      else sessionStorage.removeItem(storageKey(identity));
      setStorageError(null);
    } catch {
      setStorageError("room_history_unavailable");
    }
  }, [identity, state.identity, state.rooms]);

  useEffect(() => {
    if (!identity || !connected) {
      refreshRef.current = () => {};
      setState((previous) =>
        identity && previous.identity === identity
          ? { ...previous, error: null }
          : { identity, rooms: {}, error: null },
      );
      return;
    }
    let active = true;
    let busy = false;
    let pending = false;
    let trailing: ReturnType<typeof setTimeout> | undefined;
    let offset = 0;
    let lastRequest = -Infinity;
    setState((previous) =>
      previous.identity === identity
        ? previous
        : { identity, rooms: {}, error: null },
    );
    const scheduleRefresh = (delay: number) => {
      if (trailing !== undefined) return;
      trailing = setTimeout(() => {
        trailing = undefined;
        void refresh();
      }, delay);
    };
    const refresh = async () => {
      if (document.visibilityState === "hidden") return;
      if (busy) {
        pending = true;
        return;
      }
      const current = latest.current;
      if (current.identity !== identity) return;
      const rooms = current.slugs.flatMap((slug) => {
        const cursor = current.cursors[slug];
        const summary =
          stateRef.current.identity === identity
            ? stateRef.current.rooms[slug]
            : undefined;
        return cursor === undefined ||
          (summary?.cursor === cursor &&
            summary.unread > SIDEBAR_UNREAD_EXACT_LIMIT)
          ? []
          : [{ slug, cursor }];
      });
      if (!rooms.length) return;
      const delay = 2_000 - (Date.now() - lastRequest);
      if (delay > 0) {
        scheduleRefresh(delay);
        return;
      }
      if (offset >= rooms.length) offset = 0;
      const batch = rooms.slice(offset, offset + 25);
      const observedAtRequest = new Map(
        batch.map(({ slug }) => [slug, observations.current[slug] ?? 0]),
      );
      const requestedSlugs = new Set(batch.map(({ slug }) => slug));
      inFlight.current = requestedSlugs;
      offset += batch.length;
      lastRequest = Date.now();
      busy = true;
      try {
        const response = await request(batch);
        if (!active || latest.current.identity !== identity) return;
        if (!response.ok) {
          setState((previous) => ({
            identity,
            rooms: previous.identity === identity ? previous.rooms : {},
            error: "room_activity_unavailable",
          }));
          return;
        }
        setState((previous) => {
          const next = {
            ...(previous.identity === identity ? previous.rooms : {}),
          };
          for (const [index, room] of response.rooms.entries()) {
            const sent = batch[index];
            if (
              sent &&
              latest.current.slugs.includes(room.slug) &&
              latest.current.cursors[room.slug] === sent.cursor &&
              (observations.current[room.slug] ?? 0) ===
                observedAtRequest.get(room.slug) &&
              (latest.current.roomCheckpoint === current.roomCheckpoint ||
                latest.current.roomCheckpoint?.roomSlug !== room.slug)
            )
              next[room.slug] = {
                cursor: sent.cursor,
                unread: room.unread,
                lastActivityAt: room.lastActivityAt,
              };
          }
          return { identity, rooms: next, error: null };
        });
      } catch {
        if (active && latest.current.identity === identity)
          setState((previous) => ({
            identity,
            rooms: previous.identity === identity ? previous.rooms : {},
            error: "room_activity_unavailable",
          }));
      } finally {
        if (inFlight.current === requestedSlugs) inFlight.current = null;
        busy = false;
        if (active && pending) {
          pending = false;
          scheduleRefresh(Math.max(0, 2_000 - (Date.now() - lastRequest)));
        }
      }
    };
    refreshRef.current = () => void refresh();
    void refresh();
    const timer = setInterval(() => void refresh(), 15_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      refreshRef.current = () => {};
      clearInterval(timer);
      clearTimeout(trailing);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [identity, connected, request]);

  useEffect(() => {
    if (
      roomCheckpoint &&
      (stateRef.current.rooms[roomCheckpoint.roomSlug]?.unread ?? 0) >
        SIDEBAR_UNREAD_EXACT_LIMIT
    )
      resumeRoom(roomCheckpoint.roomSlug);
  }, [identity, roomCheckpoint, resumeRoom]);

  useEffect(() => {
    const timer = setTimeout(() => refreshRef.current(), 2_000);
    return () => clearTimeout(timer);
  }, [watched, roomCheckpoint, resumeRevision]);

  const unread: Record<string, number> = {};
  const activity: Record<string, string> = {};
  if (connected && state.identity === identity) {
    for (const slug of slugs) {
      const summary = state.rooms[slug];
      if (summary && summary.cursor === cursors[slug]) {
        unread[slug] = summary.unread;
        if (summary.lastActivityAt) activity[slug] = summary.lastActivityAt;
      }
    }
  }
  return {
    unread,
    activity,
    error: (state.identity === identity ? state.error : null) ?? storageError,
    resumeRoom,
  };
}

import { useEffect, useRef, useState } from "react";

import type { RoomActivityRequest, RoomActivityResult } from "./chat/useChat";

type Summary = { cursor: string | null; unread: number };

export function useRoomUnread(
  identity: string | null,
  connected: boolean,
  slugs: readonly string[],
  cursors: Record<string, string | null | undefined>,
  request: (rooms: RoomActivityRequest[]) => Promise<RoomActivityResult>,
  roomCheckpoint?: { roomSlug: string; cursor: string | null } | null,
) {
  const latest = useRef({ identity, slugs, cursors });
  latest.current = { identity, slugs, cursors };
  const refreshRef = useRef<() => void>(() => {});
  const watched = JSON.stringify(slugs.map((slug) => [slug, cursors[slug]]));
  const [state, setState] = useState<{
    identity: string | null;
    rooms: Record<string, Summary>;
    error: string | null;
  }>({ identity: null, rooms: {}, error: null });

  useEffect(() => {
    if (!identity || !connected) {
      refreshRef.current = () => {};
      setState({ identity, rooms: {}, error: null });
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
        return cursor === undefined ? [] : [{ slug, cursor }];
      });
      if (!rooms.length) return;
      const delay = 2_000 - (Date.now() - lastRequest);
      if (delay > 0) {
        scheduleRefresh(delay);
        return;
      }
      if (offset >= rooms.length) offset = 0;
      const batch = rooms.slice(offset, offset + 25);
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
              latest.current.cursors[room.slug] === sent.cursor
            )
              next[room.slug] = { cursor: sent.cursor, unread: room.unread };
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
    const timer = setTimeout(() => refreshRef.current(), 2_000);
    return () => clearTimeout(timer);
  }, [watched, roomCheckpoint]);

  const unread: Record<string, number> = {};
  if (connected && state.identity === identity) {
    for (const slug of slugs) {
      const summary = state.rooms[slug];
      if (summary && summary.cursor === cursors[slug])
        unread[slug] = summary.unread;
    }
  }
  return {
    unread,
    error: state.identity === identity ? state.error : null,
  };
}

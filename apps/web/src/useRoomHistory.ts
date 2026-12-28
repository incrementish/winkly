import { useCallback, useEffect, useRef, useState } from "react";

import { isRecord } from "./isRecord";

const KEY = "chatter.roomHistory";

export type RoomVisit = {
  slug: string;
  visitedAt: string;
  lastWroteAt?: string;
  lastActivityAt?: string;
};
type History = {
  rooms: RoomVisit[];
  removed: string[];
  favorites: string[];
  muted: string[];
};

function load(): { history: History; error: string | null } {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === null)
      return {
        history: { rooms: [], removed: [], favorites: [], muted: [] },
        error: null,
      };
    const value: unknown = JSON.parse(stored);
    const rooms: unknown = Array.isArray(value)
      ? value
      : isRecord(value)
        ? value.rooms
        : null;
    const removed: unknown = Array.isArray(value)
      ? []
      : isRecord(value)
        ? value.removed
        : null;
    const favorites: unknown = isRecord(value) ? (value.favorites ?? []) : [];
    const muted: unknown = isRecord(value) ? (value.muted ?? []) : [];
    if (
      !Array.isArray(rooms) ||
      !Array.isArray(removed) ||
      !Array.isArray(favorites) ||
      !favorites.every((slug): slug is string => typeof slug === "string") ||
      !Array.isArray(muted) ||
      !muted.every((slug): slug is string => typeof slug === "string") ||
      !removed.every((slug): slug is string => typeof slug === "string") ||
      !rooms.every(
        (room: unknown): room is RoomVisit =>
          isRecord(room) &&
          typeof room.slug === "string" &&
          typeof room.visitedAt === "string" &&
          Number.isFinite(Date.parse(room.visitedAt)) &&
          (room.lastWroteAt === undefined ||
            (typeof room.lastWroteAt === "string" &&
              Number.isFinite(Date.parse(room.lastWroteAt)))) &&
          (room.lastActivityAt === undefined ||
            (typeof room.lastActivityAt === "string" &&
              Number.isFinite(Date.parse(room.lastActivityAt)))),
      )
    )
      throw new Error("Invalid room history");
    return { history: { rooms, removed, favorites, muted }, error: null };
  } catch {
    return {
      history: { rooms: [], removed: [], favorites: [], muted: [] },
      error: "room_history_unavailable",
    };
  }
}

export function useRoomHistory(roomSlug: string | null, lastWroteAt?: string) {
  const [initial] = useState(load);
  const [history, setHistory] = useState(initial.history);
  const [error, setError] = useState(initial.error);
  const current = useRef(initial.history);
  const loadFailed = useRef(Boolean(initial.error));
  const update = useCallback((next: History) => {
    current.current = next;
    setHistory(next);
    if (loadFailed.current) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      setError(null);
    } catch {
      setError("room_history_unavailable");
    }
  }, []);

  useEffect(() => {
    if (!roomSlug || !lastWroteAt) return;
    const room = current.current.rooms.find((item) => item.slug === roomSlug);
    if (!room || (room.lastWroteAt && room.lastWroteAt >= lastWroteAt)) return;
    update({
      ...current.current,
      rooms: current.current.rooms.map((item) =>
        item.slug === roomSlug ? { ...item, lastWroteAt } : item,
      ),
    });
  }, [roomSlug, lastWroteAt, history.rooms, update]);

  const recordActivity = useCallback(
    (activity: Record<string, string>) => {
      let changed = false;
      const rooms = current.current.rooms.map((room) => {
        const lastActivityAt = activity[room.slug];
        if (
          !lastActivityAt ||
          (room.lastActivityAt &&
            Date.parse(room.lastActivityAt) >= Date.parse(lastActivityAt))
        )
          return room;
        changed = true;
        return { ...room, lastActivityAt };
      });
      if (changed) update({ ...current.current, rooms });
    },
    [update],
  );

  const remove = useCallback(
    (slug: string) =>
      update({
        ...current.current,
        rooms: current.current.rooms.filter((room) => room.slug !== slug),
        removed: [...new Set([...current.current.removed, slug])],
      }),
    [update],
  );
  const recordInteraction = useCallback(
    (slug: string) => {
      if (current.current.rooms.some((room) => room.slug === slug)) return;
      update({
        ...current.current,
        rooms: [
          { slug, visitedAt: new Date().toISOString() },
          ...current.current.rooms,
        ],
        removed: current.current.removed.filter((room) => room !== slug),
      });
    },
    [update],
  );
  const togglePreference = useCallback(
    (key: "favorites" | "muted", slug: string) => {
      const values = current.current[key];
      update({
        ...current.current,
        rooms: current.current.rooms.some((room) => room.slug === slug)
          ? current.current.rooms
          : [
              { slug, visitedAt: new Date().toISOString() },
              ...current.current.rooms,
            ],
        removed: current.current.removed.filter((room) => room !== slug),
        [key]: values.includes(slug)
          ? values.filter((value) => value !== slug)
          : [...values, slug],
      });
    },
    [update],
  );
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (event.key !== KEY) return;
      const next = load();
      if (!next.error) {
        loadFailed.current = false;
        current.current = next.history;
        setHistory(next.history);
      }
      setError(next.error);
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  return {
    rooms: history.rooms,
    favorites: history.favorites,
    muted: history.muted,
    error,
    remove,
    recordInteraction,
    recordActivity,
    toggleFavorite: (slug: string) => togglePreference("favorites", slug),
    toggleMuted: (slug: string) => togglePreference("muted", slug),
  };
}

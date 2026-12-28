import { useCallback, useEffect, useState } from "react";

import { parseActivityCursor } from "./chat/messages";
import type { ChatMessage } from "./chat/types";

const PREFIX = "chatter.roomRead:";

function keyFor(identity: string, slug: string) {
  return `${PREFIX}${encodeURIComponent(identity)}:${encodeURIComponent(slug)}`;
}

function load(key: string): string | null | undefined {
  const raw = localStorage.getItem(key);
  if (raw === null) return undefined;
  const value: unknown = JSON.parse(raw);
  if (value === null) return null;
  const cursor = parseActivityCursor(value);
  if (!cursor) throw new Error("Invalid room read cursor");
  return cursor;
}

function parts(cursor: string): [string, number] {
  const separator = cursor.indexOf(":");
  return [cursor.slice(0, separator), Number(cursor.slice(separator + 1))];
}

export function observedCursor(
  checkpoint: string | null,
  previous: string | null | undefined,
  messages: readonly ChatMessage[],
): string | null {
  let start = checkpoint;
  if (checkpoint && previous) {
    const [epoch, sequence] = parts(checkpoint);
    const [previousEpoch, previousSequence] = parts(previous);
    if (epoch === previousEpoch && previousSequence > sequence)
      start = previous;
  }
  const observed = messages
    .map((message) => parseActivityCursor(message.activityCursor))
    .filter((cursor): cursor is string => cursor !== undefined)
    .map(parts);
  let epoch: string;
  let sequence: number;
  if (start) {
    [epoch, sequence] = parts(start);
  } else {
    const epochs = new Set(observed.map(([itemEpoch]) => itemEpoch));
    if (epochs.size !== 1) return null;
    const [onlyEpoch] = epochs;
    if (onlyEpoch === undefined) return null;
    epoch = onlyEpoch;
    sequence = 0;
  }
  const present = new Set(
    observed
      .filter(([itemEpoch]) => itemEpoch === epoch)
      .map(([, itemSequence]) => itemSequence),
  );
  while (present.has(sequence + 1)) sequence += 1;
  return sequence === 0 ? null : `${epoch}:${sequence}`;
}

export function useRoomReadCursors(
  identity: string | null,
  slugs: readonly string[],
) {
  const [state, setState] = useState<{
    identity: string | null;
    cursors: Record<string, string | null | undefined>;
    error: string | null;
  }>({ identity: null, cursors: {}, error: null });

  useEffect(() => {
    if (!identity) {
      setState({ identity: null, cursors: {}, error: null });
      return;
    }
    const refresh = () => {
      try {
        const cursors = Object.fromEntries(
          slugs.map((slug) => [slug, load(keyFor(identity, slug))]),
        );
        setState({ identity, cursors, error: null });
      } catch {
        setState((previous) => ({
          identity,
          cursors: previous.identity === identity ? previous.cursors : {},
          error: "room_history_unavailable",
        }));
      }
    };
    const changed = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key.startsWith(`${PREFIX}${encodeURIComponent(identity)}:`)
      )
        refresh();
    };
    refresh();
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [identity, slugs]);

  const markObserved = useCallback(
    (
      checkpoint: { roomSlug: string; cursor: string | null },
      messages: readonly ChatMessage[],
    ) => {
      if (!identity) return;
      try {
        const key = keyFor(identity, checkpoint.roomSlug);
        const previous = load(key);
        const next = observedCursor(
          checkpoint.cursor,
          previous,
          messages.filter(
            (message) => message.roomSlug === checkpoint.roomSlug,
          ),
        );
        if (previous !== next) localStorage.setItem(key, JSON.stringify(next));
        setState((state) =>
          state.identity === identity &&
          state.cursors[checkpoint.roomSlug] === next &&
          state.error === null
            ? state
            : {
                identity,
                cursors: {
                  ...(state.identity === identity ? state.cursors : {}),
                  [checkpoint.roomSlug]: next,
                },
                error: null,
              },
        );
      } catch {
        setState((state) => ({
          identity,
          cursors: state.identity === identity ? state.cursors : {},
          error: "room_history_unavailable",
        }));
      }
    },
    [identity],
  );

  return {
    cursors: state.identity === identity ? state.cursors : {},
    error: state.identity === identity ? state.error : null,
    markObserved,
  };
}

import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { ChatMessage } from "./chat/types";
import { observedCursor, useRoomReadCursors } from "./useRoomReadCursors";

const epoch = "12345678-1234-1234-1234-123456789abc";
const otherEpoch = "abcdefab-1234-1234-1234-123456789abc";
const cursor = (sequence: number, value = epoch) => `${value}:${sequence}`;
const message = (sequence: number, value = epoch): ChatMessage => ({
  id: `${sequence}`,
  roomSlug: "general",
  guestId: "someone",
  nickname: "Someone",
  text: "Hello",
  sentAt: "2026-01-01T00:00:00.000Z",
  activityCursor: cursor(sequence, value),
});

describe("room read cursors", () => {
  it("only advances across consecutive observed messages", () => {
    expect(observedCursor(cursor(5), undefined, [message(7)])).toBe(cursor(5));
    expect(observedCursor(cursor(5), undefined, [message(7), message(6)])).toBe(
      cursor(7),
    );
    expect(observedCursor(cursor(5), cursor(8), [message(9)])).toBe(cursor(9));
    expect(observedCursor(null, undefined, [message(2)])).toBeNull();
    expect(observedCursor(null, undefined, [message(1), message(2)])).toBe(
      cursor(2),
    );
    expect(
      observedCursor(null, undefined, [message(1), message(1, otherEpoch)]),
    ).toBeNull();
  });

  it("persists separately per identity and synchronizes storage changes", () => {
    const slugs = ["general"];
    const { result, rerender, unmount } = renderHook(
      ({ identity }: { identity: string }) =>
        useRoomReadCursors(identity, slugs),
      { initialProps: { identity: "alice" } },
    );
    act(() =>
      result.current.markObserved({ roomSlug: "general", cursor: cursor(5) }, [
        message(6),
      ]),
    );
    expect(result.current.cursors.general).toBe(cursor(6));
    rerender({ identity: "bob" });
    expect(result.current.cursors.general).toBeUndefined();
    rerender({ identity: "alice" });
    expect(result.current.cursors.general).toBe(cursor(6));

    act(() => {
      localStorage.setItem(
        "chatter.roomRead:alice:general",
        JSON.stringify(cursor(8)),
      );
      window.dispatchEvent(
        new StorageEvent("storage", { key: "chatter.roomRead:alice:general" }),
      );
    });
    expect(result.current.cursors.general).toBe(cursor(8));
    unmount();
  });

  it("surfaces invalid saved state instead of overwriting it", () => {
    localStorage.setItem("chatter.roomRead:alice:general", '"invalid"');
    const slugs = ["general"];
    const { result } = renderHook(() => useRoomReadCursors("alice", slugs));
    expect(result.current.error).toBe("room_history_unavailable");
    act(() =>
      result.current.markObserved({ roomSlug: "general", cursor: null }, []),
    );
    expect(result.current.error).toBe("room_history_unavailable");
    expect(localStorage.getItem("chatter.roomRead:alice:general")).toBe(
      '"invalid"',
    );
  });
});

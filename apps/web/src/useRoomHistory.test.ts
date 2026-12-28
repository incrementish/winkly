import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useRoomHistory } from "./useRoomHistory";

describe("room history", () => {
  it("keeps visits out of history until an interaction and preserves removal across visits", () => {
    localStorage.removeItem("chatter.roomHistory");
    const { result, rerender, unmount } = renderHook(
      ({ slug }: { slug: string | null }) => useRoomHistory(slug),
      { initialProps: { slug: "general" as string | null } },
    );
    expect(result.current.rooms).toEqual([]);
    act(() => result.current.recordInteraction("general"));
    expect(result.current.rooms).toMatchObject([{ slug: "general" }]);
    act(() => result.current.remove("general"));
    rerender({ slug: null });
    rerender({ slug: "general" });
    expect(result.current.rooms).toEqual([]);
    unmount();

    const restored = renderHook(() => useRoomHistory("general"));
    expect(restored.result.current.rooms).toEqual([]);
    act(() => restored.result.current.recordInteraction("general"));
    expect(restored.result.current.rooms).toMatchObject([{ slug: "general" }]);
  });

  it("preserves existing entries and creates entries for preference changes", () => {
    localStorage.setItem(
      "chatter.roomHistory",
      JSON.stringify({
        rooms: [{ slug: "first", visitedAt: "2026-01-01T00:00:00.000Z" }],
        removed: [],
        favorites: [],
        muted: [],
      }),
    );
    const { result, unmount } = renderHook(() => useRoomHistory("second"));
    act(() => result.current.toggleFavorite("second"));
    act(() =>
      result.current.recordActivity({ first: "2026-01-01T12:00:00.000Z" }),
    );
    expect(result.current.favorites).toEqual(["second"]);
    unmount();
    const restored = renderHook(() => useRoomHistory(null));
    expect(restored.result.current.rooms).toMatchObject([
      { slug: "second" },
      { slug: "first", lastActivityAt: "2026-01-01T12:00:00.000Z" },
    ]);
  });

  it("records a message received before the interaction is acknowledged", () => {
    localStorage.removeItem("chatter.roomHistory");
    const sentAt = "2026-01-01T12:00:00.000Z";
    const { result } = renderHook(() => useRoomHistory("general", sentAt));
    expect(result.current.rooms).toEqual([]);
    act(() => result.current.recordInteraction("general"));
    expect(result.current.rooms).toMatchObject([
      { slug: "general", lastWroteAt: sentAt },
    ]);
  });
});

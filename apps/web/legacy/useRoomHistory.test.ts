import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useRoomHistory } from "./useRoomHistory";

describe("room history", () => {
  it("persists visits and writes until removed, including across reloads", () => {
    const sentAt = new Date().toISOString();
    const { result, unmount } = renderHook(
      ({ slug, written }: { slug: string | null; written?: string }) =>
        useRoomHistory(slug, written),
      { initialProps: { slug: "general", written: sentAt } },
    );
    expect(result.current.rooms).toMatchObject([
      { slug: "general", lastWroteAt: sentAt },
    ]);
    unmount();

    const restored = renderHook(() => useRoomHistory("general", sentAt));
    expect(restored.result.current.rooms).toHaveLength(1);
    act(() => restored.result.current.remove("general"));
    restored.unmount();

    const initialProps: { slug: string | null } = { slug: "general" };
    const removed = renderHook(
      ({ slug }: { slug: string | null }) => useRoomHistory(slug),
      { initialProps },
    );
    expect(removed.result.current.rooms).toEqual([]);
    act(() => removed.result.current.prepareVisit("general"));
    removed.rerender({ slug: null });
    removed.rerender({ slug: "general" });
    expect(removed.result.current.rooms).toMatchObject([{ slug: "general" }]);
    removed.unmount();
  });
});

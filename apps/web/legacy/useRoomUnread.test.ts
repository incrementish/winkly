import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { RoomActivityRequest, RoomActivityResult } from "./chat/useChat";
import { useRoomUnread } from "./useRoomUnread";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("room unread summaries", () => {
  it("requests bounded batches and refreshes the remaining rooms", async () => {
    vi.useFakeTimers();
    const slugs = Array.from({ length: 28 }, (_, index) => `room-${index}`);
    const cursors = Object.fromEntries(slugs.map((slug) => [slug, null]));
    const request = vi.fn(async (rooms: RoomActivityRequest[]) => ({
      ok: true as const,
      rooms: rooms.map(({ slug }) => ({ slug, unread: 6 })),
    }));
    const { result } = renderHook(() =>
      useRoomUnread("alice", true, slugs, cursors, request),
    );
    await act(async () => {});
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]?.[0]).toHaveLength(25);
    expect(result.current.unread["room-0"]).toBe(6);
    expect(result.current.unread["room-27"]).toBeUndefined();
    await act(() => vi.advanceTimersByTimeAsync(15_000));
    expect(request.mock.calls[1]?.[0]).toHaveLength(3);
    expect(result.current.unread["room-27"]).toBe(6);
  });

  it("discards responses for a cursor changed while a request was in flight", async () => {
    vi.useFakeTimers();
    let finish!: (result: RoomActivityResult) => void;
    const request = vi
      .fn<(rooms: RoomActivityRequest[]) => Promise<RoomActivityResult>>()
      .mockImplementationOnce(
        () => new Promise<RoomActivityResult>((resolve) => (finish = resolve)),
      )
      .mockResolvedValue({
        ok: true,
        rooms: [{ slug: "general", unread: 1 }],
      });
    const slugs = ["general"];
    const initialProps: { cursor: string | null } = { cursor: null };
    const { result, rerender } = renderHook(
      ({ cursor }: { cursor: string | null }) =>
        useRoomUnread("alice", true, slugs, { general: cursor }, request),
      { initialProps },
    );
    rerender({ cursor: "12345678-1234-1234-1234-123456789abc:2" });
    await act(async () => {
      finish({ ok: true, rooms: [{ slug: "general", unread: 6 }] });
    });
    expect(result.current.unread.general).toBeUndefined();
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(result.current.unread.general).toBe(1);
  });

  it("retries a changed cursor when the original request outlasts the refresh delay", async () => {
    vi.useFakeTimers();
    let finish!: (result: RoomActivityResult) => void;
    const request = vi
      .fn<(rooms: RoomActivityRequest[]) => Promise<RoomActivityResult>>()
      .mockImplementationOnce(
        () => new Promise<RoomActivityResult>((resolve) => (finish = resolve)),
      )
      .mockResolvedValue({
        ok: true,
        rooms: [{ slug: "general", unread: 1 }],
      });
    const initialProps: { cursor: string | null } = { cursor: null };
    const { result, rerender } = renderHook(
      ({ cursor }: { cursor: string | null }) =>
        useRoomUnread("alice", true, ["general"], { general: cursor }, request),
      { initialProps },
    );
    rerender({ cursor: "12345678-1234-1234-1234-123456789abc:2" });
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    await act(async () => {
      finish({ ok: true, rooms: [{ slug: "general", unread: 6 }] });
    });
    expect(result.current.unread.general).toBeUndefined();
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(request).toHaveBeenCalledTimes(2);
    expect(result.current.unread.general).toBe(1);
  });

  it("refreshes after throttling instead of dropping a focus event", async () => {
    vi.useFakeTimers();
    const request = vi.fn(async () => ({
      ok: true as const,
      rooms: [{ slug: "general", unread: 1 }],
    }));
    renderHook(() =>
      useRoomUnread("alice", true, ["general"], { general: null }, request),
    );
    await act(() => vi.advanceTimersByTimeAsync(2_500));
    expect(request).toHaveBeenCalledTimes(2);
    act(() => window.dispatchEvent(new Event("focus")));
    await act(() => vi.advanceTimersByTimeAsync(1_500));
    expect(request).toHaveBeenCalledTimes(3);
  });

  it("surfaces request failures and clears them after a successful refresh", async () => {
    vi.useFakeTimers();
    const request = vi
      .fn<(rooms: RoomActivityRequest[]) => Promise<RoomActivityResult>>()
      .mockResolvedValue({
        ok: true,
        rooms: [{ slug: "general", unread: 2 }],
      })
      .mockResolvedValueOnce({ ok: false, error: "unavailable" });
    const { result } = renderHook(() =>
      useRoomUnread("alice", true, ["general"], { general: null }, request),
    );
    await act(async () => {});
    expect(result.current.error).toBe("room_activity_unavailable");
    await act(() => vi.advanceTimersByTimeAsync(15_000));
    expect(result.current.error).toBeNull();
    expect(result.current.unread.general).toBe(2);
  });

  it("does not display an old identity's in-flight results", async () => {
    let finish!: (result: RoomActivityResult) => void;
    const request = vi
      .fn<(rooms: RoomActivityRequest[]) => Promise<RoomActivityResult>>()
      .mockImplementationOnce(
        () => new Promise<RoomActivityResult>((resolve) => (finish = resolve)),
      )
      .mockResolvedValue({
        ok: true,
        rooms: [{ slug: "general", unread: 1 }],
      });
    const { result, rerender } = renderHook(
      ({ identity }) =>
        useRoomUnread(identity, true, ["general"], { general: null }, request),
      { initialProps: { identity: "alice" } },
    );
    rerender({ identity: "bob" });
    await act(async () => {
      finish({ ok: true, rooms: [{ slug: "general", unread: 6 }] });
    });
    expect(result.current.unread.general).toBe(1);
  });

  it("waits until a hidden tab becomes visible to request summaries", async () => {
    let visibility: DocumentVisibilityState = "hidden";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(
      () => visibility,
    );
    const request = vi.fn(async () => ({
      ok: true as const,
      rooms: [{ slug: "general", unread: 1 }],
    }));
    const { result } = renderHook(() =>
      useRoomUnread("alice", true, ["general"], { general: null }, request),
    );
    expect(request).not.toHaveBeenCalled();
    visibility = "visible";
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(request).toHaveBeenCalledTimes(1);
    expect(result.current.unread.general).toBe(1);
  });

  it("refreshes when a room is reopened even if its read cursor is unchanged", async () => {
    vi.useFakeTimers();
    const request = vi
      .fn<(rooms: RoomActivityRequest[]) => Promise<RoomActivityResult>>()
      .mockResolvedValueOnce({
        ok: true,
        rooms: [{ slug: "general", unread: 6 }],
      })
      .mockResolvedValue({
        ok: true,
        rooms: [{ slug: "general", unread: 0 }],
      });
    const initialProps: {
      checkpoint: { roomSlug: string; cursor: null } | null;
    } = { checkpoint: null };
    const { result, rerender } = renderHook(
      ({
        checkpoint,
      }: {
        checkpoint: { roomSlug: string; cursor: null } | null;
      }) =>
        useRoomUnread(
          "alice",
          true,
          ["general"],
          { general: null },
          request,
          checkpoint,
        ),
      { initialProps },
    );
    await act(async () => {});
    expect(result.current.unread.general).toBe(6);
    rerender({ checkpoint: { roomSlug: "general", cursor: null } });
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(result.current.unread.general).toBe(0);
  });
});

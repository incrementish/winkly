import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { RoomActivityRequest, RoomActivityResult } from "./chat/useChat";
import { useRoomUnread } from "./useRoomUnread";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe("room unread summaries", () => {
  it("exposes message activity without polling a saturated room again", async () => {
    vi.useFakeTimers();
    const lastActivityAt = "2026-01-01T12:00:00.000Z";
    const request = vi.fn(async () => ({
      ok: true as const,
      rooms: [{ slug: "general", unread: 6, lastActivityAt }],
    }));
    const { result } = renderHook(() =>
      useRoomUnread("alice", true, ["general"], { general: null }, request),
    );
    await act(async () => {});
    expect(result.current.activity.general).toBe(lastActivityAt);
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(request).toHaveBeenCalledTimes(1);
    expect(result.current.activity.general).toBe(lastActivityAt);
  });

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

  it("stops polling saturated rooms while continuing to update other rooms", async () => {
    vi.useFakeTimers();
    const request = vi.fn(async (rooms: RoomActivityRequest[]) => ({
      ok: true as const,
      rooms: rooms.map(({ slug }) => ({
        slug,
        unread: slug === "busy" ? 6 : 2,
      })),
    }));
    const { result } = renderHook(() =>
      useRoomUnread(
        "alice",
        true,
        ["busy", "quiet"],
        { busy: null, quiet: null },
        request,
      ),
    );
    await act(async () => {});
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(result.current.unread.busy).toBe(6);
    expect(request.mock.calls[0]?.[0].map((room) => room.slug)).toEqual([
      "busy",
      "quiet",
    ]);
    expect(request.mock.calls.slice(1).length).toBeGreaterThan(0);
    for (const [rooms] of request.mock.calls.slice(1))
      expect(rooms.map((room) => room.slug)).toEqual(["quiet"]);
  });

  it("resumes a saturated room when its read cursor changes in another tab", async () => {
    vi.useFakeTimers();
    const request = vi
      .fn<(rooms: RoomActivityRequest[]) => Promise<RoomActivityResult>>()
      .mockResolvedValueOnce({
        ok: true,
        rooms: [{ slug: "general", unread: 6 }],
      })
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
    await act(async () => {});
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(request).toHaveBeenCalledTimes(1);
    expect(result.current.unread.general).toBe(6);
    rerender({ cursor: "12345678-1234-1234-1234-123456789abc:2" });
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(request).toHaveBeenCalledTimes(2);
    expect(result.current.unread.general).toBe(1);
  });

  it("keeps a room paused through a connection interruption", async () => {
    vi.useFakeTimers();
    const request = vi.fn(async () => ({
      ok: true as const,
      rooms: [{ slug: "general", unread: 6 }],
    }));
    const { result, rerender } = renderHook(
      ({ connected }: { connected: boolean }) =>
        useRoomUnread(
          "alice",
          connected,
          ["general"],
          { general: null },
          request,
        ),
      { initialProps: { connected: true } },
    );
    await act(async () => {});
    rerender({ connected: false });
    expect(result.current.unread.general).toBeUndefined();
    rerender({ connected: true });
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(request).toHaveBeenCalledTimes(1);
    expect(result.current.unread.general).toBe(6);
  });

  it("keeps a saturated room paused across a page reload until opened", async () => {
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
    const useTestHook = () =>
      useRoomUnread("alice", true, ["general"], { general: null }, request);
    const first = renderHook(useTestHook);
    await act(async () => {});
    expect(first.result.current.unread.general).toBe(6);
    first.unmount();
    const second = renderHook(useTestHook);
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(request).toHaveBeenCalledTimes(1);
    expect(second.result.current.unread.general).toBe(6);
    act(() => second.result.current.resumeRoom("general"));
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(second.result.current.unread.general).toBe(0);
    second.unmount();
    const third = renderHook(useTestHook);
    await act(async () => {});
    expect(request).toHaveBeenCalledTimes(3);
    expect(third.result.current.unread.general).toBe(0);
  });

  it("reports invalid saved summaries without overwriting them", async () => {
    sessionStorage.setItem("chatter.roomUnread:alice", "invalid");
    const request = vi.fn(async () => ({
      ok: true as const,
      rooms: [{ slug: "general", unread: 2 }],
    }));
    const { result } = renderHook(() =>
      useRoomUnread("alice", true, ["general"], { general: null }, request),
    );
    await act(async () => {});
    expect(result.current.error).toBe("room_history_unavailable");
    expect(sessionStorage.getItem("chatter.roomUnread:alice")).toBe("invalid");
  });

  it("refreshes a saved pause when the read cursor changed before reload", async () => {
    sessionStorage.setItem(
      "chatter.roomUnread:alice",
      JSON.stringify({ general: { cursor: null } }),
    );
    const request = vi.fn(async () => ({
      ok: true as const,
      rooms: [{ slug: "general", unread: 1 }],
    }));
    const cursor = "12345678-1234-1234-1234-123456789abc:2";
    const { result } = renderHook(() =>
      useRoomUnread("alice", true, ["general"], { general: cursor }, request),
    );
    await act(async () => {});
    expect(request).toHaveBeenCalledWith([{ slug: "general", cursor }]);
    expect(result.current.unread.general).toBe(1);
    expect(sessionStorage.getItem("chatter.roomUnread:alice")).toBeNull();
  });

  it("resumes a saturated room when its view is opened without a new checkpoint", async () => {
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
    const checkpoint = { roomSlug: "general", cursor: null };
    const { result } = renderHook(() =>
      useRoomUnread(
        "alice",
        true,
        ["general"],
        { general: null },
        request,
        checkpoint,
      ),
    );
    await act(async () => {});
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(request).toHaveBeenCalledTimes(1);
    act(() => result.current.resumeRoom("general"));
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(request).toHaveBeenCalledTimes(2);
    expect(result.current.unread.general).toBe(0);
  });

  it("discards an in-flight saturated result when the room is opened", async () => {
    vi.useFakeTimers();
    let finish!: (result: RoomActivityResult) => void;
    const request = vi
      .fn<(rooms: RoomActivityRequest[]) => Promise<RoomActivityResult>>()
      .mockImplementationOnce(
        () => new Promise<RoomActivityResult>((resolve) => (finish = resolve)),
      )
      .mockResolvedValue({
        ok: true,
        rooms: [{ slug: "general", unread: 0 }],
      });
    const initialProps: {
      checkpoint: { roomSlug: string; cursor: null } | null;
    } = { checkpoint: null };
    const { result, rerender } = renderHook(
      ({ checkpoint }) =>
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
    rerender({ checkpoint: { roomSlug: "general", cursor: null } });
    await act(async () =>
      finish({ ok: true, rooms: [{ slug: "general", unread: 6 }] }),
    );
    expect(result.current.unread.general).toBeUndefined();
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(result.current.unread.general).toBe(0);
  });

  it("discards an in-flight result when returning to the same room checkpoint", async () => {
    vi.useFakeTimers();
    let finish!: (result: RoomActivityResult) => void;
    const request = vi
      .fn<(rooms: RoomActivityRequest[]) => Promise<RoomActivityResult>>()
      .mockImplementationOnce(
        () => new Promise<RoomActivityResult>((resolve) => (finish = resolve)),
      )
      .mockResolvedValue({
        ok: true,
        rooms: [{ slug: "general", unread: 0 }],
      });
    const checkpoint = { roomSlug: "general", cursor: null };
    const { result } = renderHook(() =>
      useRoomUnread(
        "alice",
        true,
        ["general"],
        { general: null },
        request,
        checkpoint,
      ),
    );
    act(() => result.current.resumeRoom("general"));
    await act(async () =>
      finish({ ok: true, rooms: [{ slug: "general", unread: 6 }] }),
    );
    expect(result.current.unread.general).toBeUndefined();
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(result.current.unread.general).toBe(0);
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

import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useDirectChat } from "./useDirectChat";
import type { Member } from "./types";

describe("live blocked people", () => {
  it("retains a blocked person's identity if they leave before acknowledgement and removes it on unblock", async () => {
    let acknowledge: ((result: { ok: true }) => void) | undefined;
    const emitWithAck = vi.fn(
      () =>
        new Promise<{ ok: true }>((resolve) => {
          acknowledge = resolve;
        }),
    );
    const membersRef: { current: Member[] } = {
      current: [{ guestId: "ada", nickname: "Ada", role: "guest" }],
    };
    const { result } = renderHook(() =>
      useDirectChat({
        emitWithAck,
        settle: vi.fn(),
        membersRef,
        ownGuestIdsRef: { current: ["self"] },
      }),
    );

    await act(async () => {
      const blocking = result.current.direct.setBlocked("ada", true);
      membersRef.current = [];
      acknowledge?.({ ok: true });
      await blocking;
    });
    expect(result.current.direct.blockedPeople).toMatchObject([
      { guestId: "ada", nickname: "Ada" },
    ]);
    expect(result.current.direct.threads).toHaveLength(0);

    await act(async () => {
      const unblocking = result.current.direct.setBlocked("ada", false);
      acknowledge?.({ ok: true });
      await unblocking;
    });
    expect(result.current.direct.blockedPeople).toEqual([]);
  });
});

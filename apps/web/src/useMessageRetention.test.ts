import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchMessageRetention, updateMessageRetention } from "./api";
import { useMessageRetention } from "./useMessageRetention";

vi.mock("./api", () => ({
  fetchMessageRetention: vi.fn(),
  updateMessageRetention: vi.fn(),
}));

describe("message retention preference", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.mocked(fetchMessageRetention).mockReset().mockResolvedValue("day");
    vi.mocked(updateMessageRetention).mockReset().mockResolvedValue();
  });

  it("defaults to never and remembers a guest's choice in the tab", async () => {
    const { result, unmount } = renderHook(() => useMessageRetention());
    await waitFor(() => expect(result.current.status).toBe("saved"));
    expect(result.current.value).toBe("never");
    act(() => result.current.change("week"));
    await waitFor(() => expect(result.current.status).toBe("saved"));
    unmount();
    const restored = renderHook(() => useMessageRetention());
    await waitFor(() => expect(restored.result.current.value).toBe("week"));
    expect(fetchMessageRetention).not.toHaveBeenCalled();
  });

  it("loads and saves an account setting and reports save errors", async () => {
    const { result } = renderHook(() => useMessageRetention("account"));
    await waitFor(() => expect(result.current.status).toBe("saved"));
    expect(result.current.value).toBe("day");
    vi.mocked(updateMessageRetention).mockRejectedValueOnce(
      new Error("offline"),
    );
    act(() => result.current.change("hour"));
    await waitFor(() => expect(result.current.status).toBe("save-error"));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe("saved"));
    expect(updateMessageRetention).toHaveBeenLastCalledWith("account", "hour");
  });

  it("does not apply an old account's delayed setting to a new account", async () => {
    let finish!: (value: "month") => void;
    vi.mocked(fetchMessageRetention).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { result, rerender } = renderHook(
      ({ token }) => useMessageRetention(token),
      { initialProps: { token: "first" } },
    );
    await waitFor(() =>
      expect(fetchMessageRetention).toHaveBeenCalledWith("first"),
    );
    rerender({ token: "second" });
    await act(async () => finish("month"));
    await waitFor(() => expect(result.current.status).toBe("saved"));
    expect(result.current.value).toBe("day");
  });
});

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type {
  MemberProfile,
  MemberReply,
} from "../../../shared/memberProtocol.mjs";
import type { MemberRequest } from "./memberApi";
import { useMemberContact } from "./useMemberContact";

const request = vi.fn<MemberRequest>();
let features = {
  request,
  revision: 0,
  canOpenProfile: (target: string) => target.startsWith("m-"),
};
vi.mock("./components/MemberFeatures", () => ({
  useMemberFeatures: () => features,
}));
const target = `m-${"a".repeat(32)}`;
const profile: MemberProfile = {
  id: target,
  nickname: "Ada",
  avatar: "other",
  picture: null,
  age: null,
  bio: "",
  interests: [],
  languages: [],
  cityRegion: "",
  owner: false,
  blocked: false,
  canReopen: false,
  pendingIntroduction: null,
  contact: "none",
};
const reply = (contact = profile.contact): MemberReply => ({
  kind: "profile",
  profile: { ...profile, contact },
  now: Date.now(),
});
beforeEach(() => {
  vi.useFakeTimers();
  request.mockReset().mockResolvedValue(reply());
  features = { ...features, request, revision: 0 };
});
afterEach(() => vi.useRealTimers());

it("does not let an older profile poll undo a successfully sent request", async () => {
  let resolvePoll: (value: MemberReply) => void = () => {
    throw new Error("Poll not started");
  };
  request
    .mockResolvedValueOnce(reply())
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePoll = resolve;
        }),
    )
    .mockResolvedValueOnce({ kind: "ok", now: Date.now() });
  const { result } = renderHook(() => useMemberContact(target));
  await act(async () => {});
  expect(result.current.allowed).toBe(true);
  await act(() => vi.advanceTimersByTimeAsync(3000));
  await act(async () => {
    expect(await result.current.send("Hello Ada")).toBe(true);
  });
  await act(async () => resolvePoll(reply()));
  expect(result.current.allowed).toBe(false);
  expect(result.current.profile?.pendingIntroduction).toBe("Hello Ada");
});

it("keeps a failed message retry idempotent and its error visible across polling", async () => {
  request.mockImplementation(async (command) => {
    if (command.action === "profile") return reply("accepted");
    throw new Error("unavailable");
  });
  const { result } = renderHook(() => useMemberContact(target));
  await act(async () => {});
  await act(async () => {
    expect(await result.current.send("A follow-up")).toBe(false);
  });
  await act(() => vi.advanceTimersByTimeAsync(3000));
  expect(result.current.error).toBe("unavailable");
  const first = request.mock.calls.find(
    ([command]) => command.action === "send",
  )?.[0];
  request.mockResolvedValue({ kind: "ok", now: Date.now() });
  await act(async () => {
    expect(await result.current.send("A follow-up")).toBe(true);
  });
  expect(request.mock.lastCall?.[0]).toEqual(first);
  expect(result.current.error).toBeNull();
});

it("does not reuse another identity's consent or pending text for the same recipient", async () => {
  const { result, rerender } = renderHook(() => useMemberContact(target));
  await act(async () => {});
  expect(result.current.allowed).toBe(true);
  let resolveProfile: (value: MemberReply) => void = () => {
    throw new Error("Profile not requested");
  };
  features = {
    ...features,
    request: vi.fn<MemberRequest>(
      () =>
        new Promise((resolve) => {
          resolveProfile = resolve;
        }),
    ),
  };
  rerender();
  expect(result.current.profile).toBeNull();
  expect(result.current.allowed).toBe(false);
  expect(result.current.loading).toBe(true);
  await act(async () => resolveProfile(reply("unavailable")));
  expect(result.current.profile?.contact).toBe("unavailable");
  expect(result.current.allowed).toBe(false);
});

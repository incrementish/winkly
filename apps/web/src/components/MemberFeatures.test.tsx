import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../i18n";
import {
  MemberFeaturesProvider,
  MemberInboxButton,
  useMemberFeatures,
} from "./MemberFeatures";
import type {
  MemberCommand,
  MemberProfile,
} from "../../../../shared/memberProtocol.mjs";

const api = vi.hoisted(() => vi.fn());
vi.mock("../memberApi", () => ({ memberAction: api }));
const tag = `m-${"a".repeat(32)}`;
const profile: MemberProfile = {
  id: tag,
  nickname: "Ada",
  avatar: "other",
  picture: null,
  age: 25,
  bio: "Hiking",
  interests: ["Nature"],
  languages: ["Danish"],
  cityRegion: "",
  following: 2,
  followers: 3,
  owner: false,
  followed: false,
  blocked: false,
  canReopen: false,
  contact: "none",
};
let mounts = 0;
function Chat() {
  const features = useMemberFeatures();
  const [draft, setDraft] = useState("");
  useState(() => ++mounts);
  return (
    <>
      <label>
        Room draft
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
      </label>
      <button onClick={() => features?.openProfile(tag)}>Open member</button>
      <button onClick={() => features?.openProfile("self")}>
        Open own profile
      </button>
      <MemberInboxButton />
    </>
  );
}
const setup = (token: string | null = "member-token") =>
  render(
    <StrictMode>
      <MemberFeaturesProvider token={token}>
        <Chat />
      </MemberFeaturesProvider>
    </StrictMode>,
  );
beforeEach(async () => {
  await i18n.changeLanguage("en");
  mounts = 0;
  api
    .mockReset()
    .mockImplementation(async (_token: string, command: MemberCommand) => {
      if (command.action === "unread")
        return { kind: "unread", count: 0, now: Date.now() };
      if (command.action === "profile")
        return {
          kind: "profile",
          profile: { ...profile, owner: command.target === "self" },
          now: Date.now(),
        };
      if (command.action === "inbox")
        return {
          kind: "inbox",
          requests: [],
          conversations: [],
          nextPage: false,
          now: Date.now(),
        };
      return { kind: "ok", now: Date.now() };
    });
});

describe("member overlays", () => {
  it("keeps chat mounted and both chat and introduction drafts when closing and reopening", async () => {
    setup();
    fireEvent.change(screen.getByLabelText("Room draft"), {
      target: { value: "A room draft." },
    });
    const mounted = mounts;
    fireEvent.click(screen.getByText("Open member"));
    const introduction = await screen.findByRole("textbox", {
      name: "Introduce yourself",
    });
    expect(introduction).toHaveAttribute("maxlength", "500");
    fireEvent.change(introduction, {
      target: { value: "We both enjoy hiking." },
    });
    expect(
      screen.queryByRole("button", { name: /Following:/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(screen.getByLabelText("Room draft")).toHaveValue("A room draft.");
    expect(mounts).toBe(mounted);
    fireEvent.click(screen.getByText("Open member"));
    expect(
      await screen.findByRole("textbox", { name: "Introduce yourself" }),
    ).toHaveValue("We both enjoy hiking.");
    fireEvent.change(
      screen.getByRole("textbox", { name: "Introduce yourself" }),
      { target: { value: "x".repeat(500) } },
    );
    expect(screen.getByText("500/500")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Send an introduction" }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("member-token", {
        action: "introduction",
        target: tag,
        text: "x".repeat(500),
      }),
    );
  });

  it("exposes follow lists only on the owner profile and keeps guest UI unchanged", async () => {
    const guest = setup(null);
    expect(
      screen.queryByRole("button", { name: "Member inbox" }),
    ).not.toBeInTheDocument();
    expect(api).not.toHaveBeenCalled();
    guest.unmount();
    setup();
    fireEvent.click(screen.getByText("Open own profile"));
    expect(
      await screen.findByRole("button", { name: "Following: 2" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Followers: 3" }),
    ).toBeInTheDocument();
  });

  it("uses a 2000-character composer and hides messages at their deadline without waiting for a poll", async () => {
    const deadline = Date.now() + 1500;
    api.mockImplementation(async (_token: string, command: MemberCommand) => {
      if (command.action === "unread")
        return { kind: "unread", count: 0, now: Date.now() };
      if (command.action === "profile")
        return {
          kind: "profile",
          profile: { ...profile, contact: "accepted" },
          now: Date.now(),
        };
      if (command.action === "conversation")
        return {
          kind: "conversation",
          profile,
          messages: [
            {
              key: "test-message",
              own: false,
              text: "Expires now.",
              sentAt: new Date(deadline - 86400000).toISOString(),
              expiresAt: new Date(deadline).toISOString(),
            },
          ],
          nextPage: false,
          now: Date.now(),
        };
      return { kind: "ok", now: Date.now() };
    });
    setup();
    fireEvent.click(screen.getByText("Open member"));
    fireEvent.click(await screen.findByRole("button", { name: "Messages" }));
    expect(await screen.findByText("Expires now.")).toBeInTheDocument();
    const loads = api.mock.calls.filter(
      ([, command]) => command.action === "conversation",
    ).length;
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveAttribute(
      "maxlength",
      "2000",
    );
    await waitFor(
      () => expect(screen.queryByText("Expires now.")).not.toBeInTheDocument(),
      { timeout: 2500 },
    );
    expect(
      api.mock.calls.filter(([, command]) => command.action === "conversation"),
    ).toHaveLength(loads);
  });
});

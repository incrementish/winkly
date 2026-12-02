import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { StrictMode, useState } from "react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../i18n";
import { createMemberSimulation } from "../memberSimulation";
import { ProfileDialog } from "./ProfileDialog";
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
  it("keeps profile info and owner-only settings in one modal, with inbox access only outside it", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ providers: [], canDisconnect: false })),
    );
    let bio = "Hiking";
    api.mockImplementation(async (_token: string, command: MemberCommand) => {
      if (command.action === "unread")
        return { kind: "unread", count: 0, now: Date.now() };
      if (command.action === "save-profile") bio = command.bio;
      if (command.action === "profile")
        return {
          kind: "profile",
          profile: { ...profile, owner: true, bio },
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
    function UnifiedProfile() {
      const [open, setOpen] = useState(false);
      return (
        <MemberFeaturesProvider
          token="member-token"
          ownId={tag}
          onOpenOwnProfile={() => setOpen(true)}
          onOpenOverlay={() => setOpen(false)}
        >
          <Chat />
          <ProfileDialog
            open={open}
            onClose={() => setOpen(false)}
            profile={{
              nickname: "Ada",
              role: "member",
              avatar: "other",
              age: 25,
            }}
            account={{
              token: "member-token",
              nickname: "Ada",
              username: "ada",
              provider: "password",
              expiresAt: Date.now() + 60000,
            }}
            onSave={async () => ({ ok: true })}
            onDelete={async () => {}}
          />
        </MemberFeaturesProvider>
      );
    }
    render(<UnifiedProfile />);
    fireEvent.change(screen.getByLabelText("Room draft"), {
      target: { value: "Keep chatting." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Open own profile" }));
    const dialog = await screen.findByRole("dialog", { name: "Your profile" });
    await screen.findByText("Hiking");
    expect(screen.getAllByRole("dialog")).toEqual([dialog]);
    expect(
      within(dialog)
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual(["Info", "Settings"]);
    expect(
      within(dialog).queryByRole("button", { name: "Member inbox" }),
    ).toBeNull();
    expect(screen.queryByText("ada", { exact: true })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Change password" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Settings" }));
    expect(screen.getByText("ada", { exact: true })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Change password" }),
    ).toBeVisible();
    fireEvent.change(await screen.findByLabelText("About me"), {
      target: { value: "Hiking and cooking." },
    });
    await user.type(
      screen.getByRole("combobox", { name: "Interests" }),
      "Astrophotography",
    );
    await user.click(
      await screen.findByRole("option", { name: "Add “Astrophotography”" }),
    );
    await user.keyboard("{Escape}");
    await user.type(
      screen.getByRole("combobox", { name: "Languages" }),
      "French",
    );
    await user.click(await screen.findByRole("option", { name: "French" }));
    await user.keyboard("{Escape}");
    fireEvent.click(screen.getByRole("tab", { name: "Info" }));
    fireEvent.click(screen.getByRole("tab", { name: "Settings" }));
    expect(screen.getByLabelText("About me")).toHaveValue(
      "Hiking and cooking.",
    );
    expect(screen.getByRole("dialog")).toBe(dialog);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved", { exact: true });
    expect(api).toHaveBeenCalledWith(
      "member-token",
      {
        action: "save-profile",
        bio: "Hiking and cooking.",
        interests: ["Nature", "Astrophotography"],
        languages: ["Danish", "French"],
        cityRegion: "",
      },
      undefined,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    await screen.findByLabelText("Display name");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("tab", { name: "Info" }));
    await screen.findByText("Hiking and cooking.", { selector: "p" });
    expect(screen.getByRole("dialog")).toBe(dialog);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Member inbox" }));
    await screen.findByRole("dialog", { name: "Member inbox" });
    await waitFor(() => expect(screen.getAllByRole("dialog")).toHaveLength(1));
    expect(
      screen.queryByRole("button", { name: "My member profile" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Open own profile" }));
    await screen.findByRole("dialog", { name: "Your profile" });
    await screen.findByText("Hiking and cooking.", { selector: "p" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Open member" }));
    await screen.findByRole("dialog", { name: "Your profile" });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByLabelText("Room draft")).toHaveValue("Keep chatting.");
    vi.unstubAllGlobals();
  });
  it("resets a simulated conversation to an empty inbox and clears its draft without touching real member APIs", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo bio",
    );
    simulation.setPeople([{ guestId: "fake-demo", nickname: "Demo member" }]);
    const target = simulation.people[0].id;
    await simulation.request({
      action: "introduction",
      target,
      text: "A personalized introduction.",
    });
    simulation.trigger("accept", target, "");
    render(
      <MemberFeaturesProvider
        token={null}
        simulation={simulation}
        identity="demo-admin"
      >
        <Chat />
      </MemberFeaturesProvider>,
    );
    fireEvent.change(screen.getByLabelText("Room draft"), {
      target: { value: "Keep the chat draft." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Member inbox" }));
    fireEvent.click(await screen.findByRole("button", { name: "Demo member" }));
    fireEvent.change(await screen.findByRole("textbox", { name: "Message" }), {
      target: { value: "Clear the simulated draft." },
    });
    act(() => simulation.reset());
    await screen.findByRole("dialog", { name: "Simulation: Member inbox" });
    await screen.findByText("No accepted conversations yet.");
    await act(async () => {
      await simulation.request({
        action: "introduction",
        target,
        text: "A fresh introduction.",
      });
      simulation.trigger("accept", target, "");
    });
    fireEvent.click(await screen.findByRole("button", { name: "Demo member" }));
    expect(await screen.findByRole("textbox", { name: "Message" })).toHaveValue(
      "",
    );
    expect(screen.getByLabelText("Room draft")).toHaveValue(
      "Keep the chat draft.",
    );
    expect(api).not.toHaveBeenCalled();
  });

  it("keeps drafts on network errors but hides denied conversations until consent is restored", async () => {
    let failure: string | null = null;
    api.mockImplementation(async (_token: string, command: MemberCommand) => {
      if (command.action === "unread")
        return { kind: "unread", count: 0, now: Date.now() };
      if (command.action === "profile")
        return {
          kind: "profile",
          profile: { ...profile, contact: "accepted" },
          now: Date.now(),
        };
      if (command.action === "conversation") {
        if (failure) throw new Error(failure);
        return {
          kind: "conversation",
          profile,
          nextPage: false,
          now: Date.now(),
          messages: [
            {
              key: "received",
              own: false,
              text: "Previously received.",
              sentAt: new Date().toISOString(),
              expiresAt: new Date(Date.now() + 60000).toISOString(),
            },
          ],
        };
      }
      return { kind: "ok", now: Date.now() };
    });
    setup();
    fireEvent.click(screen.getByText("Open member"));
    fireEvent.click(await screen.findByRole("button", { name: "Messages" }));
    const composer = await screen.findByRole("textbox", { name: "Message" });
    fireEvent.change(composer, { target: { value: "Keep this draft." } });
    failure = "unavailable";
    await screen.findByRole("alert", {}, { timeout: 4500 });
    expect(screen.getByText("Previously received.")).toBeInTheDocument();
    expect(composer).toHaveValue("Keep this draft.");
    failure = "member_contact_unavailable";
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => {
      expect(screen.queryByText("Previously received.")).toBeNull();
      expect(screen.queryByRole("textbox", { name: "Message" })).toBeNull();
    });
    failure = null;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("textbox", { name: "Message" })).toHaveValue(
      "Keep this draft.",
    );
  });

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
      screen.getByRole("button", { name: "Send message request" }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "member-token",
        {
          action: "introduction",
          target: tag,
          text: "x".repeat(500),
        },
        undefined,
      ),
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

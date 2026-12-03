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
import { fillBox } from "../test/app";
import { ProfileDialog } from "./ProfileDialog";
import { MainMenu } from "./MainMenu";
import { RoomPanel } from "./RoomPanel";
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
  owner: false,
  blocked: false,
  favorite: false,
  favoritable: true,
  canReopen: false,
  pendingIntroduction: null,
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
      <MainMenu
        profile={{
          nickname: "Me",
          onProfile: () => features?.openProfile("self"),
          onSignOut: () => {},
        }}
        onSettings={() => {}}
      />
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
  it("retries failed favorites and clears them when the account changes", async () => {
    let failed = false;
    api.mockImplementation(async (token: string, command: MemberCommand) => {
      if (command.action === "favorites") {
        if (!failed) {
          failed = true;
          throw new Error("unavailable");
        }
        return {
          kind: "favorites",
          people: token === "first" ? [profile] : [],
          nextPage: false,
          now: Date.now(),
        };
      }
      return { kind: "unread", count: 0, now: Date.now() };
    });
    const panel = (
      <RoomPanel
        members={[]}
        selfGuestId="me"
        threads={[]}
        onOpen={() => {}}
        onSetMuted={() => {}}
        blockedIds={[]}
        blockedByIds={[]}
        onSetBlocked={() => {}}
        onOpenFavorite={() => {}}
      />
    );
    const { rerender } = render(
      <MemberFeaturesProvider token="first">{panel}</MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Retry loading favorites" }),
    );
    expect(
      await screen.findByRole("button", { name: "Profile: Ada" }),
    ).toBeVisible();
    rerender(
      <MemberFeaturesProvider token="second">{panel}</MemberFeaturesProvider>,
    );
    expect(await screen.findByText("No favorite members yet.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Profile: Ada" })).toBeNull();
  });

  it("adds members to the sidebar favorites and opens their conversation", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([
      { guestId: "fake-ada", nickname: "Ada", role: "member" },
      { guestId: "fake-guest", nickname: "Guest", role: "guest" },
    ]);
    function FavoriteChat() {
      const features = useMemberFeatures();
      return (
        <>
          <button onClick={() => features?.openProfile("fake-ada")}>
            Open Ada
          </button>
          <button onClick={() => features?.openProfile("fake-guest")}>
            Open guest
          </button>
          <RoomPanel
            members={[{ guestId: "fake-ada", nickname: "Ada", role: "member" }]}
            selfGuestId="admin"
            threads={[]}
            onOpen={() => {}}
            onSetMuted={() => {}}
            blockedIds={[]}
            blockedByIds={[]}
            onSetBlocked={() => {}}
            onOpenFavorite={(target) => features?.openConversation(target)}
          />
          {features?.conversation}
        </>
      );
    }
    render(
      <MemberFeaturesProvider token={null} simulation={simulation} inRoom>
        <FavoriteChat />
      </MemberFeaturesProvider>,
    );
    const favorites = screen
      .getByRole("button", { name: "Favorites" })
      .closest("section")!;
    expect(
      await within(favorites).findByText("No favorite members yet."),
    ).toBeVisible();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Open Ada" }));
    await user.click(
      await screen.findByRole("button", { name: "Actions for Ada" }),
    );
    await user.click(
      screen.getByRole("menuitem", { name: "Add to favorites" }),
    );
    await user.click(screen.getByRole("button", { name: "Close" }));
    const favoriteProfile = await within(favorites).findByRole("button", {
      name: "Profile: Ada",
    });
    expect(favoriteProfile.querySelector("[data-avatar]")).not.toBeNull();
    expect(
      within(favoriteProfile.closest("li")!).getAllByRole("button"),
    ).toHaveLength(2);
    await user.click(
      within(favorites).getByRole("button", { name: "Message Ada" }),
    );
    const conversation = await screen.findByRole("log", {
      name: "Direct message with Ada",
    });
    expect(conversation).toBeVisible();
    const draft = screen.getByRole("textbox", { name: "Introduce yourself" });
    await user.type(draft, "Keep this private draft");
    const roomPeople = screen.getByRole("list", {
      name: "People in this room",
    });
    const rowProfile = within(roomPeople).getByRole("button", {
      name: "Profile: Ada",
    });
    expect(rowProfile.querySelector("[data-avatar]")).not.toBeNull();
    expect(within(roomPeople).getAllByRole("button")).toHaveLength(2);
    for (const dismiss of ["button", "escape"] as const) {
      await user.click(rowProfile);
      const modal = await screen.findByRole("dialog", {
        name: "Simulation: Member profile",
      });
      expect(conversation).toBeInTheDocument();
      if (dismiss === "button") {
        await user.click(within(modal).getByRole("button", { name: "Close" }));
      } else {
        await user.keyboard("{Escape}");
      }
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(conversation).toBeVisible();
      expect(draft).toHaveTextContent("Keep this private draft");
    }
    await user.click(favoriteProfile);
    const favoriteModal = await screen.findByRole("dialog", {
      name: "Simulation: Member profile",
    });
    expect(conversation).toBeInTheDocument();
    await user.click(
      within(favoriteModal).getByRole("button", { name: "Close" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(conversation).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Actions for Ada" }));
    await user.click(
      screen.getByRole("menuitem", { name: "Remove from favorites" }),
    );
    expect(
      await within(favorites).findByText("No favorite members yet."),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Open guest" }));
    await user.click(
      await screen.findByRole("button", { name: "Actions for Guest" }),
    );
    expect(
      screen.queryByRole("menuitem", { name: "Add to favorites" }),
    ).toBeNull();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(conversation).toBeVisible();
    expect(draft).toHaveTextContent("Keep this private draft");
  });

  it("shows inline conversations with messages on each side and a counter-free composer", async () => {
    const expiresAt = new Date(Date.now() + 60000).toISOString();
    const messages = [
      {
        key: "received",
        text: "Hello from Ada",
        own: false,
        sentAt: new Date().toISOString(),
        expiresAt,
      },
    ];
    api.mockImplementation(async (_token: string, command: MemberCommand) => {
      if (command.action === "unread")
        return { kind: "unread", count: 0, now: Date.now() };
      if (command.action === "profile")
        return {
          kind: "profile",
          profile: { ...profile, contact: "accepted" },
          now: Date.now(),
        };
      if (command.action === "send")
        messages.push({
          key: command.key,
          text: command.text,
          own: true,
          sentAt: new Date().toISOString(),
          expiresAt,
        });
      if (command.action === "conversation")
        return {
          kind: "conversation",
          profile: { ...profile, contact: "accepted" },
          messages: [...messages],
          nextPage: false,
          now: Date.now(),
        };
      return { kind: "ok", now: Date.now() };
    });
    function InlineChat() {
      const features = useMemberFeatures();
      return (
        <>
          <button onClick={() => features?.openConversation(tag)}>
            Open conversation
          </button>
          {features?.conversation}
        </>
      );
    }
    render(
      <MemberFeaturesProvider token="member-token" inRoom>
        <InlineChat />
      </MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Open conversation" }));
    const received = await screen.findByText("Hello from Ada");
    const back = screen.getByRole("button", { name: "Back to the room" });
    expect(back.parentElement).toContainElement(
      screen.getByRole("button", { name: "Ada" }),
    );
    expect(received.closest("li")).toHaveAttribute("data-side", "left");
    const receivedDetails = within(received.closest("li")!).getByRole(
      "tooltip",
      { hidden: true },
    );
    expect(receivedDetails).toHaveTextContent("Expires:");
    expect(receivedDetails.querySelector("time")).toBeTruthy();
    expect(received.parentElement).toHaveAttribute(
      "aria-describedby",
      receivedDetails.id,
    );
    const composer = await screen.findByRole("textbox", { name: "Message" });
    expect(composer).toHaveAttribute("contenteditable", "true");
    expect(composer.closest(".composer-surface")).toHaveClass(
      "sticky",
      "bottom-0",
    );
    expect(
      screen.getByRole("button", { name: "Add attachments" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Choose how to send" }),
    ).toBeNull();
    expect(screen.queryByText("0/2000")).not.toBeInTheDocument();
    await user.type(composer, "Keep this draft");
    const history = screen.getByRole("log");
    history.scrollTop = 42;
    for (const dismiss of ["button", "escape", "back"] as const) {
      await user.click(screen.getByRole("button", { name: "Ada" }));
      const dialog = await screen.findByRole("dialog", {
        name: "Member profile",
      });
      expect(
        await within(dialog).findAllByRole("button", {
          name: "Back to conversation",
        }),
      ).toHaveLength(1);
      expect(
        within(dialog).queryByRole("button", { name: "Message" }),
      ).toBeNull();
      if (dismiss === "button")
        await user.click(within(dialog).getByRole("button", { name: "Close" }));
      else if (dismiss === "escape") await user.keyboard("{Escape}");
      else
        await user.click(
          within(dialog).getByRole("button", { name: "Back to conversation" }),
        );
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(screen.getByRole("log")).toBe(history);
      expect(history.scrollTop).toBe(42);
      expect(screen.getByRole("textbox", { name: "Message" })).toBe(composer);
      expect(composer).toHaveDraft("Keep this draft");
    }
    await user.clear(composer);
    fillBox(composer, "x".repeat(2001));
    expect(composer).toHaveDraft("");
    await user.type(composer, "Hello back");
    await user.click(screen.getByRole("button", { name: "Send" }));
    const sent = await screen.findByText("Hello back");
    expect(sent.closest("li")).toHaveAttribute("data-side", "right");
    const sentDetails = within(sent.closest("li")!).getByRole("tooltip", {
      hidden: true,
    });
    expect(sentDetails).toHaveTextContent("Expires:");
    expect(sentDetails.querySelector("time")).toBeTruthy();
    expect(sent.parentElement).toHaveAttribute(
      "aria-describedby",
      sentDetails.id,
    );
    expect(composer).toHaveDraft("");
    expect(screen.queryByText("0/2000")).not.toBeInTheDocument();
    await user.type(composer, "https://youtu.be/aqz-KE-bpKQ");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(
      await screen.findByRole("button", { name: "Play video" }),
    ).toBeVisible();
    await user.click(back);
    expect(screen.queryByRole("log")).not.toBeInTheDocument();
  });

  it("shows Message, not Allow messages, after unblocking someone with no request", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([{ guestId: "fake-ada", nickname: "Ada" }]);
    const target = simulation.people[0].id;
    function OpenProfile() {
      const features = useMemberFeatures();
      return (
        <button onClick={() => features?.openProfile(target)}>
          Open profile
        </button>
      );
    }
    render(
      <MemberFeaturesProvider token={null} simulation={simulation}>
        <OpenProfile />
      </MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Open profile" }));
    const actions = await screen.findByRole("button", {
      name: "Actions for Ada",
    });
    await user.click(actions);
    await user.click(await screen.findByRole("menuitem", { name: "Block" }));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Message" })).toBeNull(),
    );
    await user.click(actions);
    await user.click(await screen.findByRole("menuitem", { name: "Unblock" }));
    expect(
      await screen.findByRole("button", { name: "Message" }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Allow messages" })).toBeNull();
  });

  it.each(["request", "conversation"] as const)(
    "reports and blocks a received %s, then shows its reason and explanation in blocked people",
    async (kind) => {
      const simulation = createMemberSimulation(
        { guestId: "admin", nickname: "Admin" },
        "Demo",
      );
      simulation.setPeople([
        { guestId: "fake-report", nickname: "Reported person" },
      ]);
      const target = simulation.people[0].id;
      simulation.trigger(
        "receive-introduction",
        target,
        "The original received message.",
      );
      if (kind === "conversation")
        await simulation.request({ action: "accept", target });
      const dispatch = simulation.request;
      let failReport = true;
      const request = vi
        .spyOn(simulation, "request")
        .mockImplementation(async (command, signal) => {
          if (command.action === "report" && failReport)
            throw new Error("unavailable");
          return dispatch(command, signal);
        });
      render(
        <MemberFeaturesProvider token={null} simulation={simulation}>
          <Chat />
        </MemberFeaturesProvider>,
      );
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Inbox" }));
      if (kind === "conversation")
        await user.click(
          await screen.findByRole("button", { name: "Reported person" }),
        );
      await user.click(
        await screen.findByRole("button", { name: "Report this message" }),
      );
      let report = await screen.findByRole("dialog", {
        name: "Report this message",
      });
      expect(report).toHaveTextContent(
        "They will also be blocked and removed from your inbox.",
      );
      expect(report).not.toHaveTextContent("once enough people");
      await user.click(within(report).getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(report).not.toBeInTheDocument());
      expect(
        await simulation.request({ action: "profile", target }),
      ).toMatchObject({ profile: { blocked: false } });
      await user.click(
        screen.getByRole("button", { name: "Report this message" }),
      );
      report = await screen.findByRole("dialog", {
        name: "Report this message",
      });
      await user.click(
        within(report).getByRole("radio", { name: "Harassment or hate" }),
      );
      const explanation = "This was unwanted contact.";
      await user.type(
        within(report).getByRole("textbox", {
          name: "Additional details (optional)",
        }),
        explanation,
      );
      await user.click(
        within(report).getByRole("button", { name: "Report and block" }),
      );
      await within(report).findByRole("alert");
      expect(within(report).getByRole("textbox")).toHaveValue(explanation);
      expect(
        await simulation.request({ action: "profile", target }),
      ).toMatchObject({ profile: { blocked: false } });
      failReport = false;
      await user.click(
        within(report).getByRole("button", { name: "Report and block" }),
      );
      const inbox = await screen.findByRole("dialog", {
        name: "Simulation: Inbox",
      });
      await within(inbox).findByText(
        "Report submitted. Reported person has been blocked and removed from your inbox.",
      );
      await within(inbox).findByText("No message requests right now.");
      expect(
        within(inbox).queryByText("The original received message."),
      ).toBeNull();
      expect(
        within(inbox).queryByRole("button", { name: "Reported person" }),
      ).toBeNull();
      expect(
        request.mock.calls
          .filter(([command]) => command.action === "report")
          .at(-1)?.[0],
      ).toMatchObject({
        action: "report",
        target,
        reason: "harassment",
        note: explanation,
      });
      await user.click(within(inbox).getByRole("button", { name: "Close" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await user.click(
        screen.getByRole("button", { name: "Account menu: Me" }),
      );
      await user.click(
        await screen.findByRole("menuitem", { name: "Blocked people" }),
      );
      const blocked = await screen.findByRole("dialog", {
        name: "Simulation: Blocked people",
      });
      await within(blocked).findByText("Reported for: Harassment or hate");
      expect(within(blocked).getByText(explanation)).toBeVisible();
      await user.click(
        within(blocked).getByRole("button", { name: "Unblock" }),
      );
      await within(blocked).findByText("You haven't blocked anyone.");
      expect(api).not.toHaveBeenCalled();
    },
  );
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
    expect(within(dialog).queryByRole("button", { name: "Inbox" })).toBeNull();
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
    fireEvent.click(screen.getByRole("button", { name: "Inbox" }));
    await screen.findByRole("dialog", { name: "Inbox" });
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
    fireEvent.click(screen.getByRole("button", { name: "Inbox" }));
    fireEvent.click(await screen.findByRole("button", { name: "Demo member" }));
    fireEvent.change(await screen.findByRole("textbox", { name: "Message" }), {
      target: { value: "Clear the simulated draft." },
    });
    act(() => simulation.reset());
    await screen.findByRole("dialog", { name: "Simulation: Inbox" });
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
          profile: { ...profile, contact: "accepted" },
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
    fireEvent.click(await screen.findByRole("button", { name: "Message" }));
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
    let sent: string | null = null;
    api.mockImplementation(async (_token: string, command: MemberCommand) => {
      if (command.action === "unread")
        return { kind: "unread", count: 0, now: Date.now() };
      if (command.action === "profile" || command.action === "conversation")
        return {
          kind: command.action,
          ...(command.action === "conversation"
            ? { messages: [], nextPage: false }
            : {}),
          profile: {
            ...profile,
            pendingIntroduction: sent,
            contact: sent === null ? "none" : "unavailable",
          },
          now: Date.now(),
        };
      if (command.action === "introduction") sent = command.text;
      return { kind: "ok", now: Date.now() };
    });
    setup();
    fireEvent.change(screen.getByLabelText("Room draft"), {
      target: { value: "A room draft." },
    });
    const mounted = mounts;
    fireEvent.click(screen.getByText("Open member"));
    fireEvent.click(await screen.findByRole("button", { name: "Message" }));
    const introduction = await screen.findByRole("textbox", {
      name: "Introduce yourself",
    });
    expect(introduction).toHaveAttribute("maxlength", "500");
    expect(screen.queryByText("0/500")).not.toBeInTheDocument();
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
    fireEvent.click(await screen.findByRole("button", { name: "Message" }));
    expect(
      await screen.findByRole("textbox", { name: "Introduce yourself" }),
    ).toHaveValue("We both enjoy hiking.");
    fireEvent.change(
      screen.getByRole("textbox", { name: "Introduce yourself" }),
      { target: { value: "x".repeat(500) } },
    );
    expect(screen.queryByText("500/500")).not.toBeInTheDocument();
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
    await waitFor(() => {
      const sentIntroduction = screen.getByRole("textbox", {
        name: "Introduce yourself",
      });
      expect(sentIntroduction).toHaveValue("x".repeat(500));
      expect(sentIntroduction).toBeDisabled();
    });
    expect(
      screen.getByText("Request sent. Awaiting a response from Ada."),
    ).toBeVisible();
    expect(screen.queryByText("500/500")).toBeNull();
    expect(
      screen.queryByText(
        "One request per person, up to 5 in 24 hours. Chat after they accept.",
      ),
    ).toBeNull();
    expect(
      screen.getByRole("textbox", { name: "Introduce yourself" }),
    ).not.toHaveAttribute("aria-describedby");
    expect(
      screen.queryByRole("button", { name: "Send message request" }),
    ).toBeNull();
    expect(
      screen.queryByText(/You cannot send another message request/),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByText("Open member"));
    fireEvent.click(await screen.findByRole("button", { name: "Message" }));
    const reopenedIntroduction = await screen.findByRole("textbox", {
      name: "Introduce yourself",
    });
    expect(reopenedIntroduction).toHaveValue("x".repeat(500));
    expect(reopenedIntroduction).toBeDisabled();
    expect(
      screen.getByText("Request sent. Awaiting a response from Ada."),
    ).toBeVisible();
    expect(screen.queryByText("500/500")).toBeNull();
  });

  it("shows owner and peer profiles without follow controls and keeps guest UI unchanged", async () => {
    const guest = setup(null);
    expect(
      screen.queryByRole("button", { name: "Inbox" }),
    ).not.toBeInTheDocument();
    expect(api).not.toHaveBeenCalled();
    guest.unmount();
    setup();
    fireEvent.click(screen.getByText("Open own profile"));
    expect(
      await screen.findByRole("heading", { name: "About me" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/following|followers/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByText("Open member"));
    expect(await screen.findByText("Ada")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^(follow|unfollow)$/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Actions for Ada" }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Block" })).toBeNull();
    expect(screen.getByRole("button", { name: "Message" })).toBeVisible();
  });

  it("keeps blocking in the profile actions menu, separate from sending a request", async () => {
    const user = userEvent.setup();
    let blocked = false;
    let contacted = false;
    api.mockImplementation(async (_token: string, command: MemberCommand) => {
      if (command.action === "unread")
        return { kind: "unread", count: 0, now: Date.now() };
      if (command.action === "profile")
        return {
          kind: "profile",
          profile: {
            ...profile,
            blocked,
            contact: contacted ? "unavailable" : "none",
          },
          now: Date.now(),
        };
      if (command.action === "block" || command.action === "unblock") {
        blocked = command.action === "block";
        contacted = true;
      }
      return { kind: "ok", now: Date.now() };
    });
    setup();
    await user.click(screen.getByText("Open member"));
    const actions = await screen.findByRole("button", {
      name: "Actions for Ada",
    });
    expect(
      screen.queryByRole("textbox", { name: "Introduce yourself" }),
    ).toBeNull();
    expect(screen.getByRole("button", { name: "Message" })).toBeVisible();
    await user.click(actions);
    await user.click(await screen.findByRole("menuitem", { name: "Block" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "member-token",
        { action: "block", target: tag },
        undefined,
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Message" })).toBeNull(),
    );
    await user.click(actions);
    await user.click(await screen.findByRole("menuitem", { name: "Unblock" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "member-token",
        { action: "unblock", target: tag },
        undefined,
      ),
    );
    expect(
      api.mock.calls.some(([, command]) => command.action === "introduction"),
    ).toBe(false);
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
          profile: { ...profile, contact: "accepted" },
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
    fireEvent.click(await screen.findByRole("button", { name: "Message" }));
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

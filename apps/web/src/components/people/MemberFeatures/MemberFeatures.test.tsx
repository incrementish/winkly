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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../../i18n";
import { createMemberSimulation } from "../../../memberSimulation";
import { fillBox } from "../../../test/app";
import type { TypingApi } from "../../../chat/useTyping";
import { ProfileDialog } from "../ProfileDialog/ProfileDialog";
import { MainMenu } from "../../ui/MainMenu/MainMenu";
import { RoomPanel } from "../../rooms/RoomPanel/RoomPanel";
import { BackToRoomContext } from "../../chat/ChatHeader/ChatHeader";
import { MemberFeaturesProvider, useMemberFeatures } from "./MemberFeatures";
import type {
  MemberCommand,
  MemberProfile,
} from "../../../../../../shared/memberProtocol.mjs";

const api = vi.hoisted(() => vi.fn());
// Replies go through the schema as in the real client, which fills in what an older reply leaves out.
vi.mock("../../../memberApi", async () => {
  const { memberReplySchema } =
    await import("../../../../../../shared/memberProtocol.mjs");
  return {
    memberAction: async (...args: unknown[]) =>
      memberReplySchema.parse(await api(...args)),
  };
});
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
      <button
        onClick={() =>
          features?.openConversation(features.simulation?.people[0]?.id ?? tag)
        }
      >
        Open conversation
      </button>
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
afterEach(() => vi.useRealTimers());
beforeEach(async () => {
  await i18n.changeLanguage("en");
  mounts = 0;
  api
    .mockReset()
    .mockImplementation(async (_token: string, command: MemberCommand) => {
      if (command.action === "unread")
        return { kind: "unread", count: 0, now: Date.now() };
      if (command.action === "person-reports")
        return {
          kind: "person-reports",
          reports: [],
          nextPage: false,
          now: Date.now(),
        };
      if (command.action === "private-chats")
        return {
          kind: "private-chats",
          chats: [],
          nextPage: false,
          now: Date.now(),
        };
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
  it.each([false, true])(
    "shows the member chat's room back button only when supplied (from room: %s)",
    async (fromRoom) => {
      const simulation = createMemberSimulation(
        { guestId: "admin", nickname: "Admin" },
        "Demo",
      );
      simulation.setPeople([{ guestId: "fake-ada", nickname: "Ada" }]);
      const target = simulation.people[0].id;
      const onOpen = vi.fn();
      function Conversation() {
        const features = useMemberFeatures();
        return (
          <>
            <button onClick={() => features?.openConversation(target)}>
              Open conversation
            </button>
            <BackToRoomContext.Provider
              value={fromRoom ? () => features?.closeConversation() : null}
            >
              {features?.conversation}
            </BackToRoomContext.Provider>
          </>
        );
      }
      render(
        <MemberFeaturesProvider
          token={null}
          simulation={simulation}
          inRoom
          onConversationOpen={onOpen}
        >
          <Conversation />
        </MemberFeaturesProvider>,
      );
      const user = userEvent.setup();
      await user.click(
        screen.getByRole("button", { name: "Open conversation" }),
      );
      await screen.findByRole("log", { name: "Private chat with Ada" });
      expect(onOpen).toHaveBeenCalledOnce();
      const back = screen.queryByRole("button", { name: "Back to room" });
      if (fromRoom) {
        expect(back).toBeVisible();
        await user.click(screen.getByRole("button", { name: "Back to room" }));
        await waitFor(() => expect(screen.queryByRole("log")).toBeNull());
      } else {
        expect(back).toBeNull();
        expect(
          screen.queryByRole("button", { name: "Back to chats" }),
        ).toBeNull();
      }
    },
  );

  it("opens the profile person's chat instead of a different current conversation", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([
      { guestId: "fake-ada", nickname: "Ada", role: "member" },
      { guestId: "fake-bob", nickname: "Bob", role: "member" },
    ]);
    const bob = simulation.targetFor("fake-bob")!;
    await simulation.request({ action: "block", target: bob });
    function Navigation() {
      const features = useMemberFeatures();
      return (
        <>
          <button onClick={() => features?.openConversation("fake-ada")}>
            Open Ada chat
          </button>
          <button onClick={() => features?.openProfile("fake-bob")}>
            Open Bob profile
          </button>
          {features?.conversation}
        </>
      );
    }
    render(
      <MemberFeaturesProvider token={null} simulation={simulation} inRoom>
        <Navigation />
      </MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Open Ada chat" }));
    await screen.findByRole("log", { name: "Private chat with Ada" });
    await user.click(screen.getByRole("button", { name: "Open Bob profile" }));
    const profileDialog = await screen.findByRole("dialog", { name: "Bob" });
    expect(
      within(profileDialog).queryByRole("button", {
        name: "Back to private chat",
      }),
    ).toBeNull();
    await user.click(
      within(profileDialog).getByRole("button", { name: "View private chat" }),
    );
    await screen.findByRole("log", { name: "Private chat with Bob" });
    await user.click(screen.getByRole("button", { name: "Open Bob profile" }));
    const sameProfile = await screen.findByRole("dialog", { name: "Bob" });
    expect(
      within(sameProfile).getByRole("button", { name: "Back to private chat" }),
    ).toBeVisible();
    await user.click(
      within(sameProfile).getByRole("button", { name: "Back to private chat" }),
    );
    expect(
      screen.getByRole("log", { name: "Private chat with Bob" }),
    ).toBeVisible();
  });

  it("loads a staff profile without enabling member chat features", async () => {
    api.mockImplementation(async (_token: string, command: MemberCommand) => {
      if (command.action === "profile")
        return {
          kind: "profile",
          profile: { ...profile, owner: true },
          now: Date.now(),
        };
      if (command.action === "gallery")
        return { kind: "gallery", images: [], revision: null, now: Date.now() };
      throw new Error("Unexpected member request");
    });
    function MemberAvailability() {
      return (
        <div>
          {useMemberFeatures()
            ? "Member features enabled"
            : "Staff profile only"}
        </div>
      );
    }
    render(
      <MemberFeaturesProvider
        token={null}
        staffProfile
        staffToken="staff-token"
      >
        <MemberAvailability />
        <ProfileDialog
          open
          onClose={() => {}}
          profile={{
            nickname: "Ada",
            role: "moderator",
            avatar: "other",
            age: 25,
          }}
          account={null}
          staffToken="staff-token"
          onSave={async () => ({ ok: true })}
          onDelete={async () => {}}
        />
      </MemberFeaturesProvider>,
    );
    expect(screen.getByText("Staff profile only")).toBeVisible();
    expect(await screen.findByText("Hiking")).toBeVisible();
    expect(
      api.mock.calls.map(([token, command]) => [token, command.action]),
    ).toEqual([
      ["staff-token", "profile"],
      ["staff-token", "gallery"],
    ]);
  });

  it.each(["sent", "received"] as const)(
    "shows the %s request and acceptance with timestamps in the inbox conversation",
    async (direction) => {
      const simulation = createMemberSimulation(
        { guestId: "admin", nickname: "Admin" },
        "Demo",
      );
      simulation.setPeople([{ guestId: "fake-ada", nickname: "Ada" }]);
      const target = simulation.people[0].id;
      if (direction === "sent") {
        await simulation.request({
          action: "introduction",
          target,
          text: "The request message",
        });
      } else {
        simulation.trigger(
          "receive-introduction",
          target,
          "The request message",
        );
      }
      const before = await simulation.request({
        action: "conversation",
        target,
        page: 1,
      });
      if (before.kind !== "conversation" || !before.request)
        throw new Error("Missing request");

      function OpenConversation() {
        const features = useMemberFeatures();
        return (
          <button onClick={() => features?.openConversation(target)}>
            Open conversation
          </button>
        );
      }
      render(
        <MemberFeaturesProvider token={null} simulation={simulation}>
          <OpenConversation />
        </MemberFeaturesProvider>,
      );
      const user = userEvent.setup();
      await user.click(
        screen.getByRole("button", { name: "Open conversation" }),
      );
      const intro = (
        await screen.findByText("The request message", {
          selector: "blockquote",
        })
      ).closest(".conversation-intro");
      expect(intro).not.toBeNull();
      expect(intro!.querySelector("time")).toHaveAttribute(
        "datetime",
        before.request.sentAt,
      );

      if (direction === "sent") {
        act(() => simulation.trigger("accept", target, ""));
      } else {
        await user.click(screen.getByRole("button", { name: "Accept" }));
      }
      const after = await simulation.request({
        action: "conversation",
        target,
        page: 1,
      });
      if (after.kind !== "conversation" || !after.request?.acceptedAt)
        throw new Error("Missing acceptance time");
      const status = (
        await screen.findByText(
          direction === "sent"
            ? "Ada accepted the request"
            : "You accepted the request",
        )
      ).closest("li");
      expect(status?.querySelector("time")).toHaveAttribute(
        "datetime",
        after.request.acceptedAt,
      );
      expect(
        screen.getByRole("log").querySelector("blockquote"),
      ).toHaveTextContent("The request message");
      await act(async () => {
        await simulation.request({ action: "block", target });
      });
      const log = screen.getByRole("log");
      const blocked = await within(log).findByText("You have blocked Ada.");
      expect(status).toBeVisible();
      expect(blocked.closest("li")).toHaveAttribute("data-kind", "status");
    },
  );

  it("reacts to a received private message with the bar the rooms have, and only the recipient does", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([
      { guestId: "fake-react", nickname: "Reacting person" },
    ]);
    const target = simulation.people[0].id;
    simulation.trigger("receive-introduction", target, "Hello there.");
    await simulation.request({ action: "accept", target });
    simulation.trigger("receive-message", target, "A message to react to.");
    await simulation.request({
      action: "send",
      target,
      text: "My own message.",
      key: crypto.randomUUID(),
    });
    render(
      <MemberFeaturesProvider token={null} simulation={simulation}>
        <Chat />
      </MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Open conversation" }));
    const received = (
      await screen.findByText("A message to react to.")
    ).closest("li")!;
    const own = screen.getByText("My own message.").closest("li")!;
    expect(
      within(own).queryByRole("button", { name: "React with 👍" }),
    ).toBeNull();
    const introduction = screen.getByText("Hello there.").closest("li")!;
    expect(
      within(introduction).getByRole("button", {
        name: "Actions for Reacting person",
      }),
    ).toBeInTheDocument();
    expect(
      within(introduction).getByRole("button", { name: "React with 👍" }),
    ).toBeInTheDocument();
    await user.click(
      within(received).getByRole("button", { name: "React with 👍" }),
    );
    const chip = await within(received).findByRole("button", {
      name: /^👍 1: You/,
    });
    expect(chip).toHaveAttribute("aria-pressed", "true");
    await user.click(chip);
    await waitFor(() =>
      expect(
        within(received).queryByRole("button", { name: /^👍 1/ }),
      ).toBeNull(),
    );
  });

  it("tells the member they blocked the person, with Unblock, and brings the chat back after", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([
      { guestId: "fake-blocked", nickname: "Quiet person" },
    ]);
    const target = simulation.people[0].id;
    simulation.trigger("receive-introduction", target, "Hello there.");
    await simulation.request({ action: "accept", target });
    simulation.trigger("receive-message", target, "Said before the block.");
    await simulation.request({ action: "block", target });
    function BlockedChat() {
      const features = useMemberFeatures();
      return (
        <>
          <button onClick={() => features?.openConversation(target)}>
            Open conversation
          </button>
          {features?.conversation}
        </>
      );
    }
    render(
      <MemberFeaturesProvider token={null} simulation={simulation} inRoom>
        <BlockedChat />
      </MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Open conversation" }));
    await screen.findByText("Said before the block.");
    const notice = await screen.findByRole("alert", {}, { timeout: 4500 });
    await waitFor(() =>
      expect(notice).toHaveTextContent("You have blocked Quiet person."),
    );
    expect(screen.getByText("Said before the block.")).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "Message" })).toBeNull();
    await user.click(within(notice).getByRole("button", { name: "Unblock" }));
    expect(
      await screen.findByRole("textbox", { name: "Message" }),
    ).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
    const log = screen.getByRole("log", {
      name: "Private chat with Quiet person",
    });
    expect(
      within(log).getByText("You have blocked Quiet person."),
    ).toBeVisible();
    expect(
      within(log).getByText("You have unblocked Quiet person."),
    ).toBeVisible();
  });

  it("opens report details from the footer before withdrawal and retains notifications when reopened", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([
      { guestId: "fake-reported", nickname: "Reported person" },
    ]);
    const target = simulation.people[0].id;
    simulation.trigger("receive-introduction", target, "Original request");
    await simulation.request({ action: "accept", target });
    simulation.trigger("receive-message", target, "A received message");
    await simulation.request({ action: "block", target });
    await simulation.request({
      action: "report-person",
      target,
      key: crypto.randomUUID(),
      reason: "spam",
    });
    const dispatch = simulation.request;
    let failWithdrawal = true;
    vi.spyOn(simulation, "request").mockImplementation(
      async (command, signal) => {
        if (command.action === "withdraw-person-report" && failWithdrawal)
          throw new Error("unavailable");
        return dispatch(command, signal);
      },
    );
    function InlineChat() {
      const features = useMemberFeatures();
      return (
        <>
          <button onClick={() => features?.openConversation(target)}>
            Open conversation
          </button>
          <BackToRoomContext.Provider
            value={() => features?.closeConversation()}
          >
            {features?.conversation}
          </BackToRoomContext.Provider>
        </>
      );
    }
    render(
      <MemberFeaturesProvider token={null} simulation={simulation} inRoom>
        <InlineChat />
      </MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Open conversation" }));
    const log = await screen.findByRole("log", {
      name: "Private chat with Reported person",
    });
    expect(within(log).getByText("A received message")).toBeVisible();
    expect(log.lastElementChild).toHaveTextContent(
      "You have reported and blocked Reported person.",
    );
    expect(
      within(log).queryByText("You have blocked Reported person."),
    ).toBeNull();
    expect(
      within(log).getAllByText(
        "You have reported and blocked Reported person.",
      ),
    ).toHaveLength(1);
    expect(screen.queryByRole("textbox", { name: "Message" })).toBeNull();
    const footer = await screen.findByRole("alert");
    expect(
      within(footer).queryByRole("button", { name: "Withdraw report" }),
    ).toBeNull();
    await user.click(
      await within(footer).findByRole("button", { name: "View report" }),
    );
    const details = await screen.findByRole("dialog", {
      name: "Report about Reported person",
    });
    expect(details).toHaveTextContent("Reported for: Spam");
    expect(
      vi
        .mocked(simulation.request)
        .mock.calls.some(
          ([command]) => command.action === "withdraw-person-report",
        ),
    ).toBe(false);
    await user.click(
      within(details).getByRole("button", { name: "Withdraw report" }),
    );
    await user.click(
      within(details).getByRole("button", { name: "Withdraw and unblock" }),
    );
    expect(await within(details).findByRole("alert")).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "Message" })).toBeNull();
    failWithdrawal = false;
    await user.click(
      within(details).getByRole("button", { name: "Withdraw and unblock" }),
    );
    await waitFor(() => expect(details).not.toBeInTheDocument());
    expect(
      await screen.findByRole("textbox", { name: "Message" }),
    ).toBeVisible();
    expect(log.lastElementChild).toHaveTextContent(
      "You have withdrawn your report and unblocked Reported person.",
    );
    await user.click(screen.getByRole("button", { name: "Back to room" }));
    await user.click(screen.getByRole("button", { name: "Open conversation" }));
    const reopened = await screen.findByRole("log", {
      name: "Private chat with Reported person",
    });
    expect(
      within(reopened).getByText(
        "You have reported and blocked Reported person.",
      ),
    ).toBeVisible();
    expect(
      within(reopened).getByText(
        "You have withdrawn your report and unblocked Reported person.",
      ),
    ).toBeVisible();
    expect(within(reopened).getByText("A received message")).toBeVisible();
  });

  it("brings the composer back in the room when the person who blocked the member unblocks them", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([
      { guestId: "fake-block", nickname: "Blocking person" },
    ]);
    const target = simulation.people[0].id;
    simulation.trigger("receive-introduction", target, "Hello there.");
    await simulation.request({ action: "accept", target });
    simulation.trigger("receive-message", target, "Said before the block.");
    function InlineChat() {
      const features = useMemberFeatures();
      return (
        <>
          <button onClick={() => features?.openConversation(target)}>
            Open conversation
          </button>
          {features?.conversation}
        </>
      );
    }
    render(
      <StrictMode>
        <MemberFeaturesProvider token={null} simulation={simulation} inRoom>
          <InlineChat />
        </MemberFeaturesProvider>
      </StrictMode>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Open conversation" }));
    const first = await screen.findByRole("textbox", { name: "Message" });
    expect(first).toBeVisible();
    await user.type(first, "Unsent words");
    act(() => simulation.trigger("block", target, ""));
    const notice = await screen.findByRole("alert", {}, { timeout: 4500 });
    await waitFor(() =>
      expect(notice).toHaveTextContent(
        "You have been blocked by Blocking person.",
      ),
    );
    expect(screen.getByText("Said before the block.")).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "Message" })).toBeNull();
    act(() => simulation.trigger("unblock", target, ""));
    const back = await screen.findByRole(
      "textbox",
      { name: "Message" },
      { timeout: 4500 },
    );
    expect(back).toBeVisible();
    expect(back).toHaveDraft("Unsent words");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the retry deadline when a pending request was blocked and unblocked", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([
      { guestId: "fake-declined", nickname: "Declining person" },
    ]);
    const target = simulation.people[0].id;
    await simulation.request({
      action: "introduction",
      target,
      text: "Hello, may I write?",
    });
    simulation.trigger("block", target, "");
    simulation.trigger("unblock", target, "");
    function InlineChat() {
      const features = useMemberFeatures();
      return (
        <>
          <button onClick={() => features?.openConversation(target)}>
            Open conversation
          </button>
          {features?.conversation}
        </>
      );
    }
    render(
      <MemberFeaturesProvider token={null} simulation={simulation} inRoom>
        <InlineChat />
      </MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Open conversation" }));
    expect(
      await screen.findByText(/You can send another request after/),
    ).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "Message" })).toBeNull();
  });

  it("shows a reaction the other person gave to a message the member sent", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([{ guestId: "fake-react", nickname: "Kind person" }]);
    const target = simulation.people[0].id;
    simulation.trigger("receive-introduction", target, "Hello there.");
    await simulation.request({ action: "accept", target });
    simulation.trigger("receive-message", target, "A new message.");
    await simulation.request({
      action: "send",
      target,
      text: "Please react to this.",
      key: crypto.randomUUID(),
    });
    render(
      <MemberFeaturesProvider token={null} simulation={simulation}>
        <Chat />
      </MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Open conversation" }));
    const own = (await screen.findByText("Please react to this.")).closest(
      "li",
    )!;
    expect(within(own).queryByRole("img", { name: /👍/ })).toBeNull();
    act(() => simulation.trigger("receive-reaction", target, ""));
    const chip = await within(own).findByRole("img", {
      name: /^👍 1: Kind person/,
    });
    expect(chip).toBeVisible();
    // The sender cannot add to it.
    expect(within(own).queryByRole("button", { name: /^👍 1/ })).toBeNull();
  });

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
      if (command.action === "private-chats")
        return {
          kind: "private-chats",
          chats: [],
          nextPage: false,
          now: Date.now(),
        };
      if (command.action === "blocked")
        return {
          kind: "blocked",
          people: [],
          nextPage: false,
          now: Date.now(),
        };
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
      await screen.findByRole("button", { name: "Message Ada" }),
    ).toBeVisible();
    rerender(
      <MemberFeaturesProvider token="second">{panel}</MemberFeaturesProvider>,
    );
    expect(await screen.findByText("Nobody matches.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Message Ada" })).toBeNull();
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
            onOpen={(partner) => features?.openConversation(partner.guestId)}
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
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Favorites" }));
    expect(await screen.findByText("Nobody matches.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Open Ada" }));
    await user.click(
      await screen.findByRole("button", { name: "Actions for Ada" }),
    );
    await user.click(
      screen.getByRole("menuitem", { name: "Add to favorites" }),
    );
    await user.click(screen.getByRole("button", { name: "Close" }));
    const favoriteProfile = await screen.findByRole("button", {
      name: "Message Ada",
    });

    expect(favoriteProfile.querySelector("[data-avatar]")).not.toBeNull();
    expect(
      within(favoriteProfile.closest("li")!).getAllByRole("button"),
    ).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Message Ada" }));
    const conversation = await screen.findByRole("log", {
      name: "Private chat with Ada",
    });
    expect(conversation).toBeVisible();
    const draft = screen.getByRole("textbox", { name: "Your first message" });
    await user.type(draft, "Keep this private draft");
    const roomPeople = screen.getByRole("list", {
      name: "People",
    });
    const rowProfile = within(roomPeople).getByRole("button", {
      name: "Message Ada",
    });
    expect(rowProfile.querySelector("[data-avatar]")).not.toBeNull();
    expect(within(roomPeople).getAllByRole("button")).toHaveLength(2);
    for (const dismiss of ["button", "escape"] as const) {
      await user.click(
        within(roomPeople).getByRole("button", { name: "Actions for Ada" }),
      );
      await user.click(screen.getByRole("menuitem", { name: "View profile" }));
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
    await user.click(
      within(roomPeople).getByRole("button", { name: "Actions for Ada" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "View profile" }));
    const favoriteModal = await screen.findByRole("dialog", {
      name: "Simulation: Member profile",
    });
    expect(conversation).toBeInTheDocument();
    await user.click(
      within(favoriteModal).getByRole("button", { name: "Close" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(conversation).toBeVisible();
    await user.click(
      within(roomPeople).getByRole("button", { name: "Actions for Ada" }),
    );
    await user.click(
      screen.getByRole("menuitem", { name: "Remove from favorites" }),
    );
    expect(await screen.findByText("Nobody matches.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Open guest" }));
    await user.click(
      await screen.findByRole("button", { name: "Actions for Guest" }),
    );
    expect(
      screen.getByRole("menuitem", { name: "Add to favorites" }),
    ).toBeVisible();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(conversation).toBeVisible();
    expect(draft).toHaveTextContent("Keep this private draft");
  });

  it("shows message requests in private chats and removes them without deleting messages", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([
      { guestId: "fake-ada", nickname: "Ada", role: "member" },
    ]);
    const target = simulation.people[0].id;
    await simulation.request({
      action: "introduction",
      target,
      text: "Hello Ada",
    });

    function Panel() {
      const features = useMemberFeatures();
      return (
        <>
          <button onClick={() => features?.openConversation(target)}>
            Reopen Ada
          </button>
          <RoomPanel
            members={[]}
            selfGuestId="admin"
            threads={[]}
            onOpen={() => {}}
            onSetMuted={() => {}}
            blockedIds={[]}
            blockedByIds={[]}
            onSetBlocked={() => {}}
            onOpenFavorite={(id) => features?.openConversation(id)}
          />
          {features?.conversation}
        </>
      );
    }
    render(
      <MemberFeaturesProvider token={null} simulation={simulation} inRoom>
        <Panel />
      </MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Chats" }));
    const list = await screen.findByRole("list", {
      name: "People",
    });
    expect(await within(list).findByText("Requests you sent")).toBeVisible();
    await user.click(
      within(list).getByRole("button", { name: "Actions for Ada" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Remove" }));
    await waitFor(() =>
      expect(
        within(list).queryByRole("button", { name: "Message Ada" }),
      ).toBeNull(),
    );
    await user.click(screen.getByRole("button", { name: "Reopen Ada" }));
    expect(await screen.findByText("Hello Ada")).toBeVisible();
    expect(
      within(list).queryByRole("button", { name: "Message Ada" }),
    ).toBeNull();
    act(() => {
      simulation.trigger("accept", target, "");
      simulation.trigger("receive-message", target, "A reply");
    });
    expect(
      await within(list).findByRole("button", { name: "Message Ada" }),
    ).toBeVisible();
    expect(await screen.findByText("A reply")).toBeVisible();
  });

  it("shows an incoming initial message in private chats and opens its consent controls", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([
      { guestId: "fake-ada", nickname: "Ada", role: "member" },
    ]);
    const target = simulation.people[0].id;
    simulation.trigger("receive-introduction", target, "Hello from Ada");
    function Panel() {
      const features = useMemberFeatures();
      return (
        <>
          <RoomPanel
            members={[]}
            selfGuestId="admin"
            threads={[]}
            onOpen={() => {}}
            onSetMuted={() => {}}
            blockedIds={[]}
            blockedByIds={[]}
            onSetBlocked={() => {}}
            onOpenFavorite={(id) => features?.openConversation(id)}
          />
          {features?.conversation}
        </>
      );
    }
    render(
      <MemberFeaturesProvider token={null} simulation={simulation} inRoom>
        <Panel />
      </MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Chats" }));
    const list = await screen.findByRole("list", {
      name: "People",
    });
    expect(await within(list).findByText("Requests from others")).toBeVisible();
    const row = within(list).getByTestId("person-row");
    const message = within(row).getByRole("button", { name: "Message Ada" });
    expect(message).toHaveClass("unread");
    expect(within(row).getByText("1 unread message")).toBeInTheDocument();
    await user.click(within(list).getByRole("button", { name: "Message Ada" }));
    const request = (await screen.findByText("Hello from Ada")).closest("li")!;
    await waitFor(() => expect(message).not.toHaveClass("unread"));
    expect(
      within(request).queryByRole("button", { name: "React with 👍" }),
    ).toBeNull();
    const accept = screen.getByRole("button", { name: "Accept" });
    expect(accept).toBeVisible();
    expect(request).toContainElement(
      screen.getByRole("button", { name: "Decline" }),
    );
    await user.click(accept);
    await user.click(
      await within(request).findByRole("button", { name: "React with 👍" }),
    );
    const chip = await within(request).findByRole("button", {
      name: /^👍 1: You/,
    });
    expect(chip).toHaveAttribute("aria-pressed", "true");
    await user.click(chip);
    await waitFor(() =>
      expect(
        within(request).queryByRole("button", { name: /^👍 1/ }),
      ).toBeNull(),
    );
  });

  it.each([false, true])(
    "keeps the public chat until the incoming conversation is ready (failure: %s)",
    async (failed) => {
      let finish!: (value: unknown) => void;
      const pending = new Promise((resolve, reject) => {
        finish = (value) =>
          value instanceof Error ? reject(value) : resolve(value);
      });
      api.mockImplementation(async (_token: string, command: MemberCommand) =>
        command.action === "conversation"
          ? pending
          : { kind: "unread", count: 0, now: Date.now() },
      );
      function InlineChat() {
        const features = useMemberFeatures();
        return (
          <>
            <button onClick={() => features?.openConversation(tag)}>
              Open conversation
            </button>
            <BackToRoomContext.Provider
              value={() => features?.closeConversation()}
            >
              {features?.conversation ?? <p>Public room</p>}
            </BackToRoomContext.Provider>
          </>
        );
      }
      render(
        <MemberFeaturesProvider token="member-token" inRoom>
          <InlineChat />
        </MemberFeaturesProvider>,
      );
      const user = userEvent.setup();
      await user.click(
        screen.getByRole("button", { name: "Open conversation" }),
      );
      expect(screen.getByText("Public room")).toBeVisible();
      expect(screen.queryByRole("button", { name: "Back to room" })).toBeNull();
      await act(async () => {
        finish(
          failed
            ? new Error("unavailable")
            : {
                kind: "conversation",
                profile: { ...profile, contact: "accepted" },
                messages: [
                  {
                    key: "received",
                    text: "Ready with the header",
                    own: false,
                    sentAt: new Date().toISOString(),
                    expiresAt: new Date(Date.now() + 60000).toISOString(),
                  },
                ],
                nextPage: false,
                now: Date.now(),
              },
        );
      });
      if (failed) {
        expect(await screen.findByRole("alert")).toBeVisible();
      } else {
        expect(await screen.findByText("Ready with the header")).toBeVisible();
        expect(
          screen.getByRole("button", { name: "Back to room" }),
        ).toBeVisible();
      }
      expect(screen.queryByText("Public room")).toBeNull();
      expect(
        api.mock.calls.filter(
          ([, command]) => command.action === "conversation",
        ),
      ).toHaveLength(1);
    },
  );

  it.each([false, true])(
    "keeps missing conversations in the public room (simulation: %s)",
    async (simulated) => {
      const simulation = simulated
        ? createMemberSimulation(
            { guestId: "admin", nickname: "Admin" },
            "Demo",
          )
        : null;
      const simulatedRequest = simulation
        ? vi.spyOn(simulation, "request")
        : null;
      const requestOther = api.getMockImplementation()!;
      api.mockImplementation(async (token: string, command: MemberCommand) => {
        if (command.action === "conversation")
          throw new Error("member_not_found");
        return requestOther(token, command);
      });
      function InlineChat() {
        const features = useMemberFeatures();
        return (
          <>
            <button onClick={() => features?.openConversation(tag)}>
              Open conversation
            </button>
            {features?.conversation ?? <p>Public room</p>}
          </>
        );
      }
      const missing = vi.fn();
      render(
        <MemberFeaturesProvider
          token={simulated ? null : "member-token"}
          simulation={simulation}
          inRoom
          onConversationMissing={missing}
        >
          <InlineChat />
        </MemberFeaturesProvider>,
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Open conversation" }),
      );
      await waitFor(() => expect(missing).toHaveBeenCalledOnce());
      expect(screen.getByText("Public room")).toBeVisible();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByRole("dialog")).toBeNull();
      if (simulatedRequest)
        expect(
          simulatedRequest.mock.calls.some(
            ([command]) => command.action === "conversation",
          ),
        ).toBe(false);
    },
  );

  it("returns an open conversation to the public room if its member disappears", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([{ guestId: "fake-demo", nickname: "Demo member" }]);
    const target = simulation.people[0].id;
    simulation.trigger("receive-introduction", target, "Hello there.");
    await simulation.request({ action: "accept", target });
    const request = simulation.request;
    let missing = false;
    vi.spyOn(simulation, "request").mockImplementation((command, signal) => {
      if (missing && command.action === "conversation")
        return Promise.reject(new Error("member_not_found"));
      return request(command, signal);
    });
    function InlineChat() {
      const features = useMemberFeatures();
      return (
        <>
          <button onClick={() => features?.openConversation(target)}>
            Open conversation
          </button>
          {features?.conversation ?? <p>Public room</p>}
        </>
      );
    }
    render(
      <MemberFeaturesProvider token={null} simulation={simulation} inRoom>
        <InlineChat />
      </MemberFeaturesProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open conversation" }));
    await screen.findByRole("log", { name: "Private chat with Demo member" });
    missing = true;
    act(() =>
      simulation.trigger("receive-message", target, "A final message."),
    );
    expect(await screen.findByText("Public room")).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows inline conversations with messages on each side and a counter-free composer", async () => {
    const typing: TypingApi = {
      writers: [
        {
          guestId: tag,
          nickname: "Ada",
          active: true,
          toGuestId: "self",
          expiresAt: Date.now() + 10000,
        },
        {
          guestId: `m-${"b".repeat(32)}`,
          nickname: "Bob",
          active: true,
          toGuestId: "self",
          expiresAt: Date.now() + 10000,
        },
      ],
      update: vi.fn(),
      receive: vi.fn(),
      reset: vi.fn(),
      clearWriter: vi.fn(),
    };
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
          <BackToRoomContext.Provider
            value={() => features?.closeConversation()}
          >
            {features?.conversation}
          </BackToRoomContext.Provider>
        </>
      );
    }
    render(
      <MemberFeaturesProvider token="member-token" inRoom typing={typing}>
        <InlineChat />
      </MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Open conversation" }));
    const received = await screen.findByText("Hello from Ada");
    const expiry = within(screen.getByRole("log")).getByText(
      i18n.t("members.expiryExplanation"),
    );
    expect(expiry.closest("li")).toHaveAttribute("data-kind", "status");
    expect(expiry.closest(".chat-header-surface")).toBeNull();
    expect(
      screen.getByRole("status", { name: "Typing activity" }),
    ).toHaveTextContent(/^Ada is typing$/);
    const back = screen.getByRole("button", { name: "Back to room" });
    expect(back.parentElement).toContainElement(
      screen.getByRole("button", { name: "Ada" }),
    );
    expect(
      screen
        .getByRole("button", { name: "Ada" })
        .querySelector("[data-avatar]"),
    ).toHaveClass("h-14", "w-14");
    expect(screen.getByRole("button", { name: "Ada" })).toHaveClass(
      "text-3xl",
      "sm:text-4xl",
      "leading-tight",
      "gap-5",
      "px-5",
      "ms-2",
      "sm:ms-4",
    );
    expect(received.closest("li")).toHaveAttribute("data-side", "left");
    const receivedRow = received.closest("li")!;
    expect(
      receivedRow.querySelector("[data-avatar], [data-picture]"),
    ).toBeNull();
    expect(within(receivedRow).queryByText("Ada")).toBeNull();
    expect(receivedRow.querySelector("time")).toHaveClass("top-0", "px-3");
    expect(receivedRow.querySelector("time")).toBeVisible();
    expect(received.closest("[data-nav-id]")).toHaveAttribute("tabindex", "0");
    const messageLog = received.closest('[role="log"]') as HTMLElement;
    const hoverPill =
      receivedRow.querySelector<HTMLElement>("[data-bar] > div")!;
    expect(receivedRow.querySelector("[data-bar]")).toHaveClass(
      "bottom-[calc(100%-1rem)]",
    );
    messageLog.style.overflowX = "hidden";
    Object.defineProperty(messageLog, "clientWidth", {
      configurable: true,
      value: 300,
    });
    messageLog.getBoundingClientRect = () =>
      ({ left: 40, right: 340 }) as DOMRect;
    hoverPill.getBoundingClientRect = () => {
      const width = Number.parseFloat(hoverPill.style.maxWidth) || 400;
      return { left: 250, right: 250 + width } as DOMRect;
    };
    fireEvent.pointerEnter(receivedRow.querySelector("[data-message]")!);
    await waitFor(() => expect(hoverPill.style.maxWidth).toBe("284px"));
    expect(receivedRow).not.toHaveTextContent("Expires:");
    expect(receivedRow.querySelector("time")).toHaveAttribute(
      "title",
      expect.stringContaining("Expires:"),
    );
    expect(
      within(receivedRow).getByRole("button", { name: "Actions for Ada" }),
    ).toBeInTheDocument();
    expect(
      within(receivedRow).getByRole("button", { name: "React with 👍" }),
    ).toBeInTheDocument();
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
    expect(typing.update).toHaveBeenCalledWith(true, tag);
    const history = screen.getByRole("log");
    history.scrollTop = 42;
    for (const dismiss of ["button", "escape", "back"] as const) {
      await user.click(screen.getByRole("button", { name: "Ada" }));
      const dialog = await screen.findByRole("dialog", {
        name: "Member profile",
      });
      expect(
        await within(dialog).findAllByRole("button", {
          name: "Back to private chat",
        }),
      ).toHaveLength(1);
      expect(
        within(dialog).queryByRole("button", { name: "Private chat" }),
      ).toBeNull();
      if (dismiss === "button")
        await user.click(within(dialog).getByRole("button", { name: "Close" }));
      else if (dismiss === "escape") await user.keyboard("{Escape}");
      else
        await user.click(
          within(dialog).getByRole("button", { name: "Back to private chat" }),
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
    const sentRow = sent.closest("li")!;
    expect(sentRow.querySelector("time")).toHaveClass("top-0", "px-3");
    expect(sentRow.querySelector("time")).toBeVisible();
    expect(sentRow).not.toHaveTextContent("Expires:");
    expect(sentRow.querySelector("time")).toHaveAttribute(
      "title",
      expect.stringContaining("Expires:"),
    );
    expect(sentRow.querySelector("[data-bar]")).toBeNull();
    // Nobody reacts to or reports their own message.
    expect(
      within(sentRow).queryByRole("button", { name: "Report message" }),
    ).toBeNull();
    expect(
      within(sentRow).queryByRole("button", { name: "React with 👍" }),
    ).toBeNull();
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

  it.each([false, true])(
    "allows accepting an incoming request canceled by blocking (inline: %s)",
    async (inline) => {
      const simulation = createMemberSimulation(
        { guestId: "admin", nickname: "Admin" },
        "Demo",
      );
      simulation.setPeople([{ guestId: "fake-ada", nickname: "Ada" }]);
      const target = simulation.people[0].id;
      simulation.trigger("receive-introduction", target, "Hello there.");
      await simulation.request({ action: "block", target });
      await simulation.request({ action: "unblock", target });
      function OpenConversation() {
        const features = useMemberFeatures();
        return (
          <>
            <button onClick={() => features?.openProfile(target)}>
              Open profile
            </button>
            {features?.conversation}
          </>
        );
      }
      render(
        <MemberFeaturesProvider
          token={null}
          simulation={simulation}
          inRoom={inline}
        >
          <OpenConversation />
        </MemberFeaturesProvider>,
      );
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Open profile" }));
      const dialog = await screen.findByRole("dialog", { name: "Ada" });
      expect(
        await within(dialog).findByRole("button", { name: "Private chat" }),
      ).toBeVisible();
      expect(
        within(dialog).queryByRole("button", { name: "Allow messages" }),
      ).toBeNull();
      expect(within(dialog).queryByText(/You cannot message Ada/)).toBeNull();
      await user.click(
        within(dialog).getByRole("button", { name: "Private chat" }),
      );
      await screen.findByRole("log", { name: "Private chat with Ada" });
      expect(screen.queryByText("You declined the request")).toBeNull();
      expect(screen.queryByText(/You cannot message Ada/)).toBeNull();
      await user.click(await screen.findByRole("button", { name: "Accept" }));
      expect(
        await screen.findByRole("textbox", { name: "Message" }),
      ).toBeVisible();
    },
  );

  it("shows Private chat, not Allow messages, after unblocking someone with no request", async () => {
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
      expect(screen.queryByRole("button", { name: "Private chat" })).toBeNull(),
    );
    await user.click(actions);
    await user.click(await screen.findByRole("menuitem", { name: "Unblock" }));
    expect(
      await screen.findByRole("button", { name: "Private chat" }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Allow messages" })).toBeNull();
  });

  it.each(["request", "conversation"] as const)(
    "reports and blocks a received %s, then shows its reason and explanation in blocked people",
    async (kind) => {
      const reportLabel = "Report";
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
      if (kind === "conversation") {
        await simulation.request({ action: "accept", target });
        simulation.trigger("receive-message", target, "Unread reply.");
      }
      const dispatch = simulation.request;
      let failReport = true;
      const request = vi
        .spyOn(simulation, "request")
        .mockImplementation(async (command, signal) => {
          if (command.action === "report-person" && failReport)
            throw new Error("unavailable");
          return dispatch(command, signal);
        });
      render(
        <MemberFeaturesProvider token={null} simulation={simulation}>
          <Chat />
        </MemberFeaturesProvider>,
      );
      const user = userEvent.setup();
      await user.click(
        screen.getByRole("button", { name: "Open conversation" }),
      );
      const openReport = async () => {
        if (kind === "conversation") {
          const row = screen
            .getByText("The original received message.")
            .closest("li")!;
          await user.click(
            within(row).getByRole("button", {
              name: "Actions for Reported person",
            }),
          );
          await user.click(
            await screen.findByRole("menuitem", { name: reportLabel }),
          );
        } else
          await user.click(
            await screen.findByRole("button", { name: reportLabel }),
          );
      };
      await openReport();
      let report = await screen.findByRole("dialog", {
        name: "Report about Reported person",
      });
      expect(report).toHaveTextContent("They will also be blocked.");
      expect(report).not.toHaveTextContent("once enough people");
      await user.click(within(report).getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(report).not.toBeInTheDocument());
      expect(
        await simulation.request({ action: "profile", target }),
      ).toMatchObject({ profile: { blocked: false } });
      await openReport();
      report = await screen.findByRole("dialog", {
        name: "Report about Reported person",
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
        name: "Simulation: Messages",
      });
      if (kind === "request") {
        expect(
          (
            await within(inbox).findAllByText(
              /reported and blocked Reported person/,
            )
          ).length,
        ).toBeGreaterThan(0);
      } else {
        const log = within(inbox).getByRole("log", {
          name: "Private chat with Reported person",
        });
        expect(
          within(log).getByText("The original received message."),
        ).toBeVisible();
        expect(log.lastElementChild).toHaveTextContent(
          "You have reported and blocked Reported person.",
        );
        expect(
          within(inbox).queryByRole("textbox", { name: "Message" }),
        ).toBeNull();
        expect(
          within(inbox).getByRole("button", { name: "View report" }),
        ).toBeVisible();
        await waitFor(() => expect(report).not.toBeInTheDocument());
        const reportedRow = within(log)
          .getByText("The original received message.")
          .closest("li")!;
        const messageMenu = within(reportedRow).getByRole("button", {
          name: "Reported",
        });
        expect(messageMenu.closest("[data-message]")).toBeNull();
        expect(log.querySelector("[data-message-reported]")).toBeNull();
        await user.click(messageMenu);
        const details = await screen.findByRole("dialog", {
          name: "Report about Reported person",
        });
        expect(details).toHaveTextContent("The original received message.");
        expect(details).toHaveTextContent(explanation);
        expect(details).toHaveTextContent("Harassment or hate");
        await user.keyboard("{Escape}");
        await waitFor(() => expect(details).not.toBeInTheDocument());
        await user.click(
          within(inbox).getAllByRole("button", {
            name: "Actions for Reported person",
          })[0]!,
        );
        await user.click(
          await screen.findByRole("menuitem", { name: "View report" }),
        );
        expect(
          await screen.findByRole("dialog", {
            name: "Report about Reported person",
          }),
        ).toHaveTextContent(explanation);
        await user.keyboard("{Escape}");
      }
      expect(
        request.mock.calls
          .filter(([command]) => command.action === "report-person")
          .at(-1)?.[0],
      ).toMatchObject({
        action: "report-person",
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
        await within(blocked).findByRole("button", { name: "View report" }),
      );
      const withdrawal = await screen.findByRole("dialog", {
        name: "Report about Reported person",
      });
      await user.click(
        within(withdrawal).getByRole("button", { name: "Withdraw report" }),
      );
      await user.click(
        within(withdrawal).getByRole("button", {
          name: "Withdraw and unblock",
        }),
      );
      await within(blocked).findByText("You haven't blocked anyone.");
      expect(api).not.toHaveBeenCalled();
    },
  );
  it.each(["The original introduction.", null])(
    "opens retained report details from a blocked person's profile without undoing the report (evidence: %s)",
    async (text) => {
      api.mockImplementation(async (_token: string, command: MemberCommand) => {
        if (command.action === "profile")
          return {
            kind: "profile",
            profile: { ...profile, blocked: true, contact: "unavailable" },
            reports: [
              {
                key: "reported-introduction",
                text,
                sentAt: new Date().toISOString(),
                reason: "spam",
                note: "My report note.",
                reportedAt: new Date().toISOString(),
              },
            ],
            now: Date.now(),
          };
        if (command.action === "person-reports")
          return {
            kind: "person-reports",
            reports: [],
            nextPage: false,
            now: Date.now(),
          };
        return { kind: "unread", count: 0, now: Date.now() };
      });
      setup();
      const user = userEvent.setup();
      await user.click(screen.getByText("Open member"));
      await user.click(
        await screen.findByRole("button", { name: "Actions for Ada" }),
      );
      await user.click(
        await screen.findByRole("menuitem", { name: "View report" }),
      );
      const details = await screen.findByRole("dialog", {
        name: "Report about Ada",
      });
      expect(details).toHaveTextContent(
        text ?? "The original message is no longer available.",
      );
      expect(details).toHaveTextContent("My report note.");
      expect(details).toHaveTextContent("Reported for: Spam");
      expect(
        api.mock.calls.some(
          ([, command]) =>
            command.action === "unblock" ||
            command.action === "withdraw-person-report",
        ),
      ).toBe(false);
    },
  );

  it("keeps profile drafts while switching between the profile and editor", async () => {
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
    expect(within(dialog).queryByRole("tab")).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Inbox" })).toBeNull();
    expect(screen.queryByText("ada", { exact: true })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Change password" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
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
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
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
    fireEvent.click(
      screen.getByRole("button", { name: "Edit name and avatar" }),
    );
    await screen.findByLabelText("Display name");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await screen.findByText("Hiking and cooking.", { selector: "p" });
    expect(screen.getByRole("dialog")).toBe(dialog);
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
  it.each([false, true])(
    "closes a reset simulated conversation without opening the inbox (inline: %s)",
    async (inRoom) => {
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
      simulation.trigger("receive-message", target, "A new message.");
      function InlineChat() {
        const features = useMemberFeatures();
        return (
          <>
            <Chat />
            {features?.conversation ?? <p>Public room</p>}
          </>
        );
      }
      render(
        <MemberFeaturesProvider
          token={null}
          simulation={simulation}
          identity="demo-admin"
          inRoom={inRoom}
        >
          <InlineChat />
        </MemberFeaturesProvider>,
      );
      fireEvent.change(screen.getByLabelText("Room draft"), {
        target: { value: "Keep the chat draft." },
      });
      fireEvent.click(
        screen.getByRole("button", { name: "Open conversation" }),
      );
      const composer = await screen.findByRole("textbox", { name: "Message" });
      if (inRoom) fillBox(composer, "Clear the simulated draft.");
      else
        fireEvent.change(composer, {
          target: { value: "Clear the simulated draft." },
        });
      act(() => simulation.reset());
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(screen.getByText("Public room")).toBeVisible();
      await act(async () => {
        await simulation.request({
          action: "introduction",
          target,
          text: "A fresh introduction.",
        });
        simulation.trigger("accept", target, "");
        simulation.trigger("receive-message", target, "A fresh reply.");
      });
      fireEvent.click(
        screen.getByRole("button", { name: "Open conversation" }),
      );
      const freshComposer = await screen.findByRole("textbox", {
        name: "Message",
      });
      if (inRoom) expect(freshComposer.textContent).toBe("");
      else expect(freshComposer).toHaveValue("");
      expect(screen.getByLabelText("Room draft")).toHaveValue(
        "Keep the chat draft.",
      );
      expect(api).not.toHaveBeenCalled();
    },
  );

  it("keeps drafts on network errors and keeps a refused conversation on screen, without a way to write, until consent is restored", async () => {
    let failure: string | null = null;
    api.mockImplementation(async (_token: string, command: MemberCommand) => {
      if (command.action === "unread")
        return { kind: "unread", count: 0, now: Date.now() };
      if (command.action === "person-reports")
        return {
          kind: "person-reports",
          reports: [],
          nextPage: false,
          now: Date.now(),
        };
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
    fireEvent.click(
      await screen.findByRole("button", { name: "Private chat" }),
    );
    const composer = await screen.findByRole("textbox", { name: "Message" });
    fireEvent.change(composer, { target: { value: "Keep this draft." } });
    failure = "unavailable";
    await screen.findByRole("alert", {}, { timeout: 4500 });
    expect(screen.getByText("Previously received.")).toBeInTheDocument();
    expect(composer).toHaveValue("Keep this draft.");
    failure = "member_contact_unavailable";
    await waitFor(
      () => {
        expect(screen.queryByRole("textbox", { name: "Message" })).toBeNull();
        expect(screen.getByRole("alert")).toHaveTextContent(
          "You have been blocked by Ada.",
        );
      },
      { timeout: 4500 },
    );
    // What was said stays; only the way to write is taken away.
    expect(screen.getByText("Previously received.")).toBeVisible();
    expect(screen.getByRole("log")).toContainElement(
      screen.getByText("Previously received."),
    );
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.queryByRole("button", { name: "React with 👍" })).toBeNull();
    failure = null;
    expect(
      await screen.findByRole(
        "textbox",
        { name: "Message" },
        { timeout: 4500 },
      ),
    ).toHaveValue("Keep this draft.");
    expect(screen.queryByRole("alert")).toBeNull();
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
    fireEvent.click(
      await screen.findByRole("button", { name: "Private chat" }),
    );
    const introduction = await screen.findByRole("textbox", {
      name: "Your first message",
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
    fireEvent.click(
      await screen.findByRole("button", { name: "Private chat" }),
    );
    expect(
      await screen.findByRole("textbox", { name: "Your first message" }),
    ).toHaveValue("We both enjoy hiking.");
    fireEvent.change(
      screen.getByRole("textbox", { name: "Your first message" }),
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
        name: "Your first message",
      });
      expect(sentIntroduction).toHaveValue("x".repeat(500));
      expect(sentIntroduction).toBeDisabled();
    });
    expect(
      screen.getByText("x".repeat(500), { selector: "blockquote" }),
    ).toBeVisible();
    expect(
      screen.getByText("Request sent. Awaiting a response from Ada."),
    ).toBeVisible();
    expect(screen.queryByText("500/500")).toBeNull();
    expect(
      screen.queryByText(
        "One request per person, up to 20 an hour. Chat after they accept.",
      ),
    ).toBeNull();
    expect(
      screen.getByRole("textbox", { name: "Your first message" }),
    ).not.toHaveAttribute("aria-describedby");
    expect(
      screen.queryByRole("button", { name: "Send message request" }),
    ).toBeNull();
    expect(screen.queryByText(/You cannot message/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByText("Open member"));
    fireEvent.click(
      await screen.findByRole("button", { name: "Private chat" }),
    );
    const reopenedIntroduction = await screen.findByRole("textbox", {
      name: "Your first message",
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
    expect(screen.getByRole("button", { name: "Private chat" })).toBeVisible();
  });

  it("shows when profile notifications are off and updates when they are enabled", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByText("Open member"));
    let dialog = await screen.findByRole("dialog", { name: "Ada" });
    const actions = await within(dialog).findByRole("button", {
      name: "Actions for Ada",
    });
    expect(
      within(dialog).queryByRole("img", { name: "Notifications off" }),
    ).toBeNull();
    await user.click(actions);
    await user.click(
      await screen.findByRole("menuitem", { name: "Turn off notifications" }),
    );
    expect(
      within(dialog).getByRole("img", { name: "Notifications off" }),
    ).toBeVisible();
    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByText("Open member"));
    dialog = await screen.findByRole("dialog", { name: "Ada" });
    expect(
      await within(dialog).findByRole("img", { name: "Notifications off" }),
    ).toBeVisible();
    await user.click(
      within(dialog).getByRole("button", { name: "Actions for Ada" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Turn on notifications" }),
    );
    expect(
      within(dialog).queryByRole("img", { name: "Notifications off" }),
    ).toBeNull();
  });

  it("keeps blocking in the profile actions menu, separate from sending a request", async () => {
    const user = userEvent.setup();
    let blocked = false;
    let contacted = false;
    api.mockImplementation(async (_token: string, command: MemberCommand) => {
      if (command.action === "unread")
        return { kind: "unread", count: 0, now: Date.now() };
      if (command.action === "person-reports")
        return {
          kind: "person-reports",
          reports: [],
          nextPage: false,
          now: Date.now(),
        };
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
      screen.queryByRole("textbox", { name: "Your first message" }),
    ).toBeNull();
    expect(screen.getByRole("button", { name: "Private chat" })).toBeVisible();
    await user.click(actions);
    expect(
      await screen.findByRole("menuitem", { name: "Block" }),
    ).toBeVisible();
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("menuitem", { name: "Block" })).toBeNull(),
    );
    expect(screen.getByRole("dialog", { name: "Ada" })).toBeVisible();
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
      expect(screen.queryByRole("button", { name: "Private chat" })).toBeNull(),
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

  it("shows message expiry only on the timestamp, not in the message hover bar", async () => {
    const sentAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 60000).toISOString();
    const defaultReply = api.getMockImplementation()!;
    api.mockImplementation(async (token: string, command: MemberCommand) => {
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
              key: "own-expiry",
              own: true,
              text: "My expiring message.",
              sentAt,
              expiresAt,
            },
            {
              key: "received-expiry",
              own: false,
              text: "Their expiring message.",
              sentAt,
              expiresAt,
            },
            {
              key: "no-expiry",
              own: false,
              text: "A message without expiry.",
              sentAt,
              expiresAt: null,
            },
          ],
          nextPage: false,
          now: Date.now(),
        };
      return defaultReply(token, command);
    });
    setup();
    const user = userEvent.setup();
    await user.click(screen.getByText("Open member"));
    await user.click(
      await screen.findByRole("button", { name: "Private chat" }),
    );
    const expiry = i18n.t("members.expires", {
      time: new Date(expiresAt).toLocaleString([], {
        dateStyle: "short",
        timeStyle: "short",
      }),
    });
    for (const content of ["My expiring message.", "Their expiring message."]) {
      const message = await screen.findByText(content);
      const row = message.closest("li")!;
      expect(within(row).getByTitle(expiry)).toBe(row.querySelector("time"));
      await user.hover(message);
      expect(within(row).queryByText(expiry)).toBeNull();
    }
    const unexpiredRow = screen
      .getByText("A message without expiry.")
      .closest("li")!;
    expect(unexpiredRow.querySelector("time")).not.toHaveAttribute("title");
  });

  it.each([false, true])(
    "uses a 2000-character composer and hides messages without polling (deadline passes during load: %s)",
    async (late) => {
      vi.useFakeTimers();
      const deadline = Date.now() + 1500;
      api.mockImplementation(async (_token: string, command: MemberCommand) => {
        if (command.action === "read" && late) vi.setSystemTime(deadline + 1);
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
      await act(async () => {
        fireEvent.click(screen.getByText("Open member"));
      });
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Private chat" }));
      });
      const loads = api.mock.calls.filter(
        ([, command]) => command.action === "conversation",
      ).length;
      expect(screen.getByRole("textbox", { name: "Message" })).toHaveAttribute(
        "maxlength",
        "2000",
      );
      if (!late) {
        expect(screen.getByText("Expires now.")).toBeInTheDocument();
        await act(async () => vi.advanceTimersByTimeAsync(1499));
        expect(screen.getByText("Expires now.")).toBeInTheDocument();
      }
      await act(async () => vi.advanceTimersByTimeAsync(late ? 0 : 1));
      expect(screen.queryByText("Expires now.")).not.toBeInTheDocument();
      expect(
        api.mock.calls.filter(
          ([, command]) => command.action === "conversation",
        ),
      ).toHaveLength(loads);
    },
  );
});

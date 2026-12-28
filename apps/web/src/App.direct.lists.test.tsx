import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { stubRooms } from "./test/app";
import { publicIdentityTag } from "./identity";
import { SidebarList } from "../components/layout/SidebarList/SidebarList";
import {
  bob,
  carol,
  ada,
  dm,
  fromMe,
  enter,
  people,
  threads,
  returnToRoom,
  threadAction,
  receive,
  pane,
  log,
} from "./test/direct";

beforeEach(() => {
  stubRooms();
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
});
afterEach(() => vi.restoreAllMocks());

const row = (name: string) =>
  threads()
    .getByRole("button", { name: `Message ${name}` })
    .closest("li")!;
const unread = (name: string) =>
  within(row(name))
    .queryByText(/unread message/)
    ?.textContent?.match(/\b\d+ unread messages?\b/)?.[0] ?? null;

describe("direct messages", () => {
  describe("conversation actions", () => {
    it("removes a live chat from the list without losing history and restores it on a new message", async () => {
      const { user, server } = await enter();
      receive(server, dm({ text: "First message" }));
      await threadAction(user, "Bob", "Remove from list");
      await waitFor(() =>
        expect(
          threads().queryByRole("button", { name: "Message Bob" }),
        ).toBeNull(),
      );
      await user.click(people().getByRole("button", { name: "Message Bob" }));
      expect(log("Bob").getByText("First message")).toBeVisible();
      expect(
        threads().queryByRole("button", { name: "Message Bob" }),
      ).toBeNull();
      receive(server, dm({ text: "New message" }));
      expect(
        threads().getByRole("button", { name: "Message Bob" }),
      ).toBeVisible();
      expect(log("Bob").getByText("First message")).toBeVisible();
    });
    it("opens a public profile with the keyboard and restores focus when closed", async () => {
      const { user, server } = await enter();
      receive(server, dm());
      const avatar = threads().getByRole("button", {
        name: "Actions for Bob",
      });
      avatar.focus();
      await user.keyboard("{Enter}");
      await user.keyboard("{Enter}");
      const profile = within(
        await screen.findByRole("dialog", {
          name: "Profile: Bob",
        }),
      );
      expect(profile.getByText("Bob")).toBeVisible();
      expect(profile.getByLabelText("Gender")).toHaveTextContent("Male");
      expect(profile.getAllByText("Male")).toHaveLength(1);
      expect(profile.getByText("Status")).toBeVisible();
      expect(profile.getByLabelText("Status")).toHaveTextContent("Online");
      expect(profile.getByLabelText("Status")).toHaveClass("text-right");
      expect(profile.queryByRole("textbox")).toBeNull();
      expect(screen.queryByRole("menu")).toBeNull();
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await waitFor(() => expect(avatar).toHaveFocus());
    });

    it("keeps long public identities out of the avatar profile", async () => {
      const person = {
        ...bob,
        guestId: "test-lab-guest-with-a-long-identity",
        nickname: "coffee_heron2",
      };
      const { user, server } = await enter([person]);
      receive(
        server,
        dm({ fromGuestId: person.guestId, fromNickname: person.nickname }),
      );
      await threadAction(user, "coffee_heron2", "View profile");
      const profile = await screen.findByRole("dialog", {
        name: "Profile: coffee_heron2",
      });
      expect(within(profile).getByLabelText("Public tag").textContent).toBe(
        publicIdentityTag(person.guestId).slice(-8),
      );
      expect(profile).not.toHaveTextContent(publicIdentityTag(person.guestId));
    });

    it("blocks and unblocks a conversation from its actions menu, but not a moderator", async () => {
      const { user, server } = await enter();
      receive(server, dm());
      receive(
        server,
        dm({
          fromGuestId: ada.guestId,
          fromNickname: ada.nickname,
          fromRole: "moderator",
          fromAvatar: "other",
        }),
      );
      await threadAction(user, "Bob", "Block Bob");
      await user.click(
        screen.getByRole("button", { name: "Blocked & reported" }),
      );
      const blocked = within(screen.getByRole("list", { name: "People" }));
      await waitFor(() =>
        expect(blocked.getByRole("img", { name: "Blocked" })).toBeVisible(),
      );
      await user.click(
        blocked.getByRole("button", { name: "Actions for Bob" }),
      );
      await user.click(
        await screen.findByRole("menuitem", { name: "Unblock" }),
      );
      await waitFor(() =>
        expect(threads().queryByRole("img", { name: "Blocked" })).toBeNull(),
      );

      await user.click(
        threads().getByRole("button", { name: "Actions for Ada Mod" }),
      );
      expect(await screen.findAllByRole("menuitem")).toHaveLength(3);
      expect(screen.queryByRole("menuitem", { name: /Block/ })).toBeNull();
    });
  });

  describe("the lists", () => {
    it("keeps actions reachable when a row is disabled", async () => {
      const user = userEvent.setup();
      render(
        <SidebarList kind="chat" label="Chats" onFocusedChange={() => {}}>
          <div className="chat-list-item" data-chat-id="blocked">
            <button type="button" className="chat-row" disabled>
              Blocked chat
            </button>
            <button type="button" className="chat-list-actions" tabIndex={0}>
              Blocked actions
            </button>
          </div>
          <div className="chat-list-item" data-chat-id="other">
            <button type="button" className="chat-row" tabIndex={-1}>
              Other chat
            </button>
          </div>
        </SidebarList>,
      );
      const actions = screen.getByRole("button", { name: "Blocked actions" });
      actions.focus();
      await user.keyboard("{ArrowDown}");
      expect(screen.getByRole("button", { name: "Other chat" })).toHaveFocus();
      await user.keyboard("{ArrowUp}");
      expect(actions).toHaveFocus();
    });

    it("uses one tab stop and arrow navigation for chat and member lists", async () => {
      const { user, server } = await enter();
      receive(server, dm());
      receive(
        server,
        dm({ fromGuestId: carol.guestId, fromNickname: carol.nickname }),
      );
      threads();
      const chatList = within(
        screen.getByRole("complementary", { name: "Chats" }),
      ).getByRole("list", { name: "People" });
      const chatRows = Array.from(
        chatList.querySelectorAll<HTMLButtonElement>(".chat-row"),
      );
      expect(chatRows).toHaveLength(2);
      expect(chatRows.filter((button) => button.tabIndex === 0)).toHaveLength(
        1,
      );
      chatRows[0]!.focus();
      await user.keyboard("{ArrowDown}");
      expect(chatRows[1]).toHaveFocus();
      await user.keyboard("{ArrowRight}");
      const action = chatRows[1]!
        .closest(".chat-list-item")!
        .querySelector<HTMLButtonElement>(".chat-list-actions")!;
      expect(action).toHaveFocus();
      expect(action.tabIndex).toBe(-1);
      await user.keyboard("{ArrowLeft}");
      expect(chatRows[1]).toHaveFocus();
      await user.tab();
      expect(chatList.contains(document.activeElement)).toBe(false);
      expect(
        document.activeElement?.closest("[data-chat-view]"),
      ).not.toBeNull();

      people();
      const memberList = within(
        screen.getByRole("complementary", { name: "People in this room" }),
      ).getByRole("list", { name: "People" });
      const memberRows = Array.from(
        memberList.querySelectorAll<HTMLButtonElement>(".chat-row"),
      );
      expect(memberRows.length).toBeGreaterThan(1);
      expect(memberRows.filter((button) => button.tabIndex === 0)).toHaveLength(
        1,
      );
      memberRows[0]!.focus();
      await user.keyboard("{End}");
      expect(memberRows.at(-1)).toHaveFocus();
      await user.keyboard("{Home}{ArrowDown}");
      expect(memberRows[1]).toHaveFocus();
    });

    it("focuses the private message box after choosing a chat", async () => {
      const { user, server } = await enter();
      receive(server, dm());
      await user.click(threads().getByRole("button", { name: "Message Bob" }));
      await waitFor(() =>
        expect(
          screen.getByRole("textbox", { name: "Message to Bob" }),
        ).toHaveFocus(),
      );
    });

    it("closes the mobile sidebar when a conversation is chosen", async () => {
      vi.stubGlobal(
        "matchMedia",
        vi.fn(() => ({
          matches: true,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        })),
      );
      const { user, server } = await enter();
      receive(server, dm());

      await user.click(screen.getByRole("button", { name: /^Show sidebar/ }));
      const mobileSidebar = document.getElementById(
        "mobile-room-sidebar-general",
      )!;
      const sheet = within(mobileSidebar);
      await user.click(
        within(sheet.getByRole("list", { name: "People" })).getByRole(
          "button",
          { name: "Message Bob" },
        ),
      );

      expect(pane("Bob")).toBeInTheDocument();
      expect(mobileSidebar).toHaveAttribute("aria-hidden", "true");
    });

    it("lists the people in the room, but not to write to oneself", async () => {
      await enter();

      expect(
        people().getByRole("button", { name: "Message Bob" }),
      ).toBeInTheDocument();
      expect(
        people().getByRole("button", { name: "Message Ada Mod" }),
      ).toBeInTheDocument();
      expect(people().getByText("(you)")).toBeInTheDocument();
      expect(
        people().queryByRole("button", { name: "Message Alice" }),
      ).toBeNull();
      expect(threads().queryAllByRole("listitem")).toHaveLength(0);
    });

    it("opens the private chat from a person without adding a conversation until something is said", async () => {
      const { user, server } = await enter();

      await user.click(people().getByRole("button", { name: "Message Bob" }));

      expect(pane("Bob")).toBeInTheDocument();
      expect(threads().queryAllByRole("listitem")).toHaveLength(0);

      await returnToRoom(user);
      receive(server, dm());
      receive(server, fromMe(carol));

      expect(
        threads().getByRole("button", { name: "Message Bob" }),
      ).toBeInTheDocument();
      expect(
        threads().getByRole("button", { name: "Message Carol" }),
      ).toBeInTheDocument();
      expect(
        people().getByRole("button", { name: "Message Bob" }),
      ).toBeInTheDocument();
    });

    it("puts the conversation with the latest activity first", async () => {
      const { server } = await enter();
      receive(server, dm());
      receive(
        server,
        dm({
          fromGuestId: carol.guestId,
          fromNickname: "Carol",
          text: "hello",
        }),
      );

      const order = () =>
        threads()
          .getAllByRole("listitem")
          .map((item) => item.textContent);
      expect(order()[0]).toMatch(/Carol/);
      expect(order()[1]).toMatch(/Bob/);

      receive(server, dm({ text: "again" }));

      expect(order()[0]).toMatch(/Bob/);
    });

    it("shows a moderator in green in both lists", async () => {
      const { server } = await enter();

      receive(
        server,
        dm({
          fromGuestId: ada.guestId,
          fromNickname: "Ada Mod",
          fromRole: "moderator",
        }),
      );

      expect(
        people().getByText("Ada Mod").closest(".moderator-row"),
      ).toBeInTheDocument();
      expect(
        threads().getByText("Ada Mod").closest(".moderator-row"),
      ).toBeInTheDocument();
    });

    it("ignores a message that is not shaped like one", async () => {
      const { server } = await enter();

      receive(server, { id: "x", text: "no sender" });
      receive(server, dm({ text: 42 }));

      expect(threads().queryAllByRole("listitem")).toHaveLength(0);
    });
  });

  describe("new activity", () => {
    it("freezes a live DM badge and preview at 5+ without losing later messages", async () => {
      const height = vi
        .spyOn(HTMLElement.prototype, "clientHeight", "get")
        .mockReturnValue(800);
      const width = vi
        .spyOn(HTMLElement.prototype, "clientWidth", "get")
        .mockReturnValue(800);
      try {
        const { user, server } = await enter();
        for (let index = 0; index < 7; index += 1)
          receive(server, dm({ text: `Message ${index}` }));

        const bobRow = within(
          screen.getByRole("button", { name: "Message Bob" }).closest("li")!,
        );
        expect(bobRow.getByText("5+")).toBeVisible();
        expect(bobRow.getByText("Message 5")).toBeVisible();
        expect(bobRow.queryByText("Message 6")).toBeNull();
        expect(document.title).toBe("(5+ messages) General \u2013 Winkly");

        await user.click(screen.getByRole("button", { name: "Message Bob" }));
        expect(await log("Bob").findByText("Message 6")).toBeVisible();
        await waitFor(() => {
          const saved = JSON.parse(sessionStorage.getItem("chatter.direct")!);
          const thread = saved.threads.find(
            (entry: { guestId: string }) => entry.guestId === bob.guestId,
          );
          expect(thread.entries).toEqual(
            expect.arrayContaining([
              expect.objectContaining({ text: "Message 6" }),
            ]),
          );
          expect(thread.unread).toBe(0);
          expect(thread.pausedPreview).toBeUndefined();
        });
        expect(document.title).toBe("General \u2013 Winkly");
      } finally {
        height.mockRestore();
        width.mockRestore();
      }
    });

    it("counts what has not been seen, in the list and the page title, until it is opened", async () => {
      const { user, server } = await enter();
      receive(server, dm());
      expect(unread("Bob")).toBe("1 unread message");
      receive(server, dm({ text: "are you there?" }));

      expect(unread("Bob")).toBe("2 unread messages");
      const personRow = within(row("Bob")).getByTestId("person-row");
      expect(
        within(personRow).getByRole("button", { name: "Message Bob" }),
      ).toHaveClass("unread");
      expect(personRow).not.toHaveClass("unread");
      expect(
        within(personRow).getByRole("button", { name: "Actions for Bob" }),
      ).not.toHaveClass("unread");
      expect(document.title).toBe("(2 messages) General \u2013 Winkly");

      await user.click(threads().getByRole("button", { name: "Message Bob" }));
      await returnToRoom(user);

      expect(unread("Bob")).toBeNull();
      expect(
        threads().getByRole("button", { name: "Message Bob" }),
      ).not.toHaveClass("unread");
      expect(document.title).toBe("General \u2013 Winkly");
    });

    it("is cleared by clicking what somebody wrote, only for them", async () => {
      const { user, server } = await enter();
      receive(server, dm({ text: "first" }));
      receive(server, dm({ text: "second" }));
      receive(
        server,
        dm({ fromGuestId: carol.guestId, fromNickname: "Carol", text: "hi" }),
      );

      await user.click(screen.getByText("first"));

      expect(unread("Bob")).toBeNull();
      expect(unread("Carol")).toBe("1 unread message");
    });

    it("is cleared by opening the chat from what they said in the room", async () => {
      const { user, server } = await enter();
      receive(server, dm());
      act(() =>
        server.latest.serverEmit("message:new", {
          id: "r1",
          roomSlug: "general",
          guestId: bob.guestId,
          nickname: "Bob",
          text: "in the room",
          sentAt: new Date().toISOString(),
        }),
      );

      await user.click(
        within(screen.getByRole("log", { name: "General" })).getByText(
          "in the room",
        ),
      );

      expect(unread("Bob")).toBeNull();
    });

    it("is cleared once the guest has written back, and not triggered by their own words", async () => {
      const { server } = await enter();
      receive(server, dm());
      receive(
        server,
        dm({ fromGuestId: carol.guestId, fromNickname: "Carol", text: "hi" }),
      );

      receive(server, fromMe(bob, "on my way"));
      receive(server, fromMe(carol, "hello"));

      expect(unread("Bob")).toBeNull();
      expect(unread("Carol")).toBeNull();
    });

    it("is not triggered by the conversation that is open, but is by another", async () => {
      const { user, server } = await enter();
      await user.click(people().getByRole("button", { name: "Message Bob" }));

      receive(server, dm({ text: "right here" }));
      receive(
        server,
        dm({
          fromGuestId: carol.guestId,
          fromNickname: "Carol",
          text: "psst",
        }),
      );

      expect(log("Bob").getByText("right here")).toBeInTheDocument();
      expect(unread("Bob")).toBeNull();
      expect(unread("Carol")).toBe("1 unread message");
    });

    it("stays when the message is only reached with the keyboard, not clicked", async () => {
      const { user, server } = await enter();
      receive(server, dm({ text: "psst" }));

      (
        screen.getByRole("log").querySelector("[data-nav-id]") as HTMLElement
      ).focus();
      await user.keyboard("{Escape}");

      expect(unread("Bob")).toBe("1 unread message");
    });

    it("is narrowed by the search above the people, and says so when nobody matches", async () => {
      const { user, server } = await enter();
      receive(server, dm());
      receive(
        server,
        dm({ fromGuestId: carol.guestId, fromNickname: "Carol", text: "hi" }),
      );

      await user.type(
        screen.getByRole("searchbox", { name: "Search chats" }),
        "bo",
      );

      expect(
        threads().getByRole("button", { name: "Message Bob" }),
      ).toBeInTheDocument();
      expect(
        threads().queryByRole("button", { name: "Message Carol" }),
      ).toBeNull();

      await user.type(
        screen.getByRole("searchbox", { name: "Search chats" }),
        "zz",
      );

      expect(threads().queryAllByRole("listitem")).toHaveLength(0);
      expect(screen.getAllByText("No chats found.")).toHaveLength(1);
    });

    it("can be switched off for one person, and back on", async () => {
      const { user, server } = await enter();
      receive(server, dm());
      receive(
        server,
        dm({ fromGuestId: carol.guestId, fromNickname: "Carol", text: "hi" }),
      );

      await threadAction(user, "Bob", "Stop notifications from Bob");

      expect(unread("Bob")).toBeNull();
      expect(unread("Carol")).toBe("1 unread message");

      receive(server, dm({ text: "still muted" }));
      expect(unread("Bob")).toBeNull();

      await threadAction(user, "Bob", "Turn on notifications from Bob");
      receive(server, dm({ text: "audible again" }));

      expect(unread("Bob")).toBe("1 unread message");
    });
  });
});

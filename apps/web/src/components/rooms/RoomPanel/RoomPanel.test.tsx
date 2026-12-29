import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { MemberCommand } from "../../../../../../shared/memberProtocol.mjs";
import { createMemberSimulation } from "../../../memberSimulation";
import { MemberFeaturesProvider } from "../../people/MemberFeatures/MemberFeatures";
import { RoomPanel } from "./RoomPanel";
import { PersonListRow } from "../../chat/DirectLists/DirectLists";

const blockedFilter = () =>
  within(screen.getByRole("group", { name: "People categories" })).getByRole(
    "button",
    { name: "Blocked & reported" },
  );

describe("unified people sidebar", () => {
  it.each([
    [1, null, "1 unread message"],
    [2, "2", "2 unread messages"],
    [5, "5", "5 unread messages"],
    [6, "5+", "More than 5 unread messages"],
    [12, "5+", "More than 5 unread messages"],
  ])("shows %i unread messages as %s", (unread, label, description) => {
    render(
      <PersonListRow
        person={{
          guestId: "ada",
          nickname: "Ada",
          role: "guest",
          avatar: "other",
        }}
        chatRow
        unread={unread}
        onMessage={() => {}}
      />,
    );

    const row = screen.getByRole("button", { name: "Message Ada" });
    if (label) expect(within(row).getByText(label)).toBeVisible();
    else expect(within(row).queryByText("1")).toBeNull();
    expect(row).toHaveClass("unread");
    expect(row).toHaveAccessibleDescription(description);
  });

  it("does not show private-message unread indicators in the room people list", async () => {
    const onMessage = vi.fn();
    render(
      <PersonListRow
        person={{
          guestId: "ada",
          nickname: "Ada",
          role: "guest",
          avatar: "other",
        }}
        memberRow
        unread={6}
        onMessage={onMessage}
      />,
    );
    const row = screen.getByRole("button", { name: "Message Ada" });
    expect(row).not.toHaveClass("unread");
    expect(row).not.toHaveAccessibleDescription();
    expect(within(row).queryByText("5+")).toBeNull();
    await userEvent.setup().click(row);
    expect(onMessage).toHaveBeenCalledOnce();
  });

  it("sorts room members alphabetically regardless of their arrival order", () => {
    render(
      <RoomPanel
        mode="members"
        members={[
          { guestId: "zoe", nickname: "Zoe", role: "guest" },
          { guestId: "bob", nickname: "bob", role: "guest" },
          { guestId: "ada", nickname: "Ada", role: "guest" },
        ]}
        selfGuestId="someone-else"
        threads={[]}
        onOpen={() => {}}
        onSetMuted={() => {}}
        blockedIds={[]}
        blockedByIds={[]}
        onSetBlocked={() => {}}
        onOpenFavorite={() => {}}
      />,
    );
    const list = screen.getByRole("list", { name: "People" });
    expect(
      within(list)
        .getAllByTestId("person-message")
        .map((row) => row.getAttribute("aria-label")),
    ).toEqual(["Message Ada", "Message bob", "Message Zoe"]);
  });

  it("keeps a frozen live preview from advancing while showing later status changes", () => {
    const person = {
      guestId: "ada",
      nickname: "Ada",
      role: "guest" as const,
      avatar: "other" as const,
    };
    const sentAt = "2026-01-01T12:00:00.000Z";
    const frozen = {
      id: "frozen",
      fromGuestId: person.guestId,
      fromNickname: person.nickname,
      fromRole: person.role,
      fromAvatar: person.avatar,
      toGuestId: "self",
      toNickname: "Self",
      toAvatar: person.avatar,
      text: "Frozen preview",
      sentAt,
    };
    const later = { ...frozen, id: "later", text: "Later message" };
    const status = {
      kind: "status" as const,
      id: "status",
      event: "left" as const,
      sentAt,
    };
    const panel = (entries: (typeof frozen | typeof status)[]) => (
      <RoomPanel
        mode="chats"
        members={[]}
        selfGuestId="self"
        threads={[
          {
            ...person,
            entries,
            unread: 6,
            present: false,
            pausedPreview: { id: frozen.id, sentAt },
          },
        ]}
        onOpen={() => {}}
        onSetMuted={() => {}}
        blockedIds={[]}
        blockedByIds={[]}
        onSetBlocked={() => {}}
        onOpenFavorite={() => {}}
      />
    );
    const { rerender } = render(panel([status, frozen, later]));
    expect(screen.getByText("Frozen preview")).toBeVisible();
    expect(screen.queryByText("Later message")).toBeNull();
    expect(screen.queryByText("Ada went offline.")).toBeNull();

    rerender(panel([frozen, status, later]));
    expect(screen.getByText("Ada went offline.")).toBeVisible();
    expect(screen.queryByText("Later message")).toBeNull();

    rerender(panel([later]));
    expect(screen.queryByText("Later message")).toBeNull();
    rerender(panel([status, later]));
    expect(screen.getByText("Ada went offline.")).toBeVisible();
    expect(screen.queryByText("Later message")).toBeNull();
  });

  it("shows the latest block and report events in blocked chat rows", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([
      { guestId: "fake-ada", nickname: "Ada", role: "member" },
    ]);
    const target = simulation.targetFor("fake-ada")!;
    await simulation.request({ action: "block", target });
    render(
      <MemberFeaturesProvider token={null} simulation={simulation}>
        <RoomPanel
          mode="chats"
          members={[]}
          selfGuestId="admin"
          threads={[]}
          onOpen={() => {}}
          onSetMuted={() => {}}
          blockedIds={[]}
          blockedByIds={[]}
          onSetBlocked={() => {}}
          onOpenFavorite={() => {}}
        />
      </MemberFeaturesProvider>,
    );
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Blocked & reported" }));
    const row = await screen.findByRole("button", { name: "Message Ada" });
    expect(await within(row).findByText("You have blocked Ada.")).toBeVisible();
    expect(within(row).getByRole("time")).toBeInTheDocument();

    await act(() =>
      simulation.request({
        action: "report-person",
        target,
        key: crypto.randomUUID(),
        reason: "spam",
      }),
    );
    expect(
      await within(row).findByText("You have reported and blocked Ada."),
    ).toBeVisible();
  });

  it("updates the sidebar as simulated unread messages cross the limit and are read", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([{ guestId: "fake-ada", nickname: "Ada" }]);
    const target = simulation.people[0].id;
    await simulation.request({ action: "introduction", target, text: "Hello" });
    simulation.trigger("accept", target, "");
    for (let index = 0; index < 5; index += 1)
      simulation.trigger("receive-message", target, `Reply ${index}`);
    render(
      <MemberFeaturesProvider token={null} simulation={simulation}>
        <RoomPanel
          mode="chats"
          members={[]}
          selfGuestId="admin"
          threads={[]}
          onOpen={() => {}}
          onSetMuted={() => {}}
          blockedIds={[]}
          blockedByIds={[]}
          onSetBlocked={() => {}}
          onOpenFavorite={() => {}}
        />
      </MemberFeaturesProvider>,
    );
    expect(await screen.findByText("5")).toBeVisible();
    act(() => simulation.trigger("receive-message", target, "Reply 5"));
    expect(await screen.findByText("5+")).toBeVisible();
    expect(await screen.findByText("Reply 5")).toBeVisible();
    const request = vi.spyOn(simulation, "request");
    act(() => simulation.trigger("receive-message", target, "Reply 6"));
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "private-chats",
          pauseSaturatedPreviews: true,
        }),
        expect.any(AbortSignal),
      ),
    );
    await waitFor(() => {
      expect(screen.getByText("Reply 5")).toBeVisible();
      expect(screen.queryByText("Reply 6")).toBeNull();
    });

    const conversation = await simulation.request({
      action: "conversation",
      target,
      page: 1,
    });
    if (conversation.kind !== "conversation")
      throw new Error("Expected conversation");
    await act(() =>
      simulation.request({
        action: "read",
        target,
        keys: conversation.messages
          .filter((message) => !message.own)
          .map((message) => message.key),
      }),
    );
    await waitFor(() => expect(screen.queryByText("5+")).toBeNull());
    expect(await screen.findByText("Reply 6")).toBeVisible();
  });

  it("opens and removes remembered rooms from the sidebar", async () => {
    const open = vi.fn();
    const remove = vi.fn();
    render(
      <RoomPanel
        mode="chats"
        roomHistory={[
          {
            slug: "general",
            name: "General",
            theme: "casual",
            selected: false,
            visitedAt: new Date().toISOString(),
            memberCount: 3,
            onOpen: open,
            onRemove: remove,
          },
        ]}
        members={[]}
        selfGuestId="admin"
        threads={[]}
        onOpen={() => {}}
        onSetMuted={() => {}}
        blockedIds={[]}
        blockedByIds={[]}
        onSetBlocked={() => {}}
        onOpenFavorite={() => {}}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /General.*3 here/ }));
    expect(open).toHaveBeenCalledOnce();
    await user.click(
      screen.getByRole("button", { name: "Actions for General" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Remove" }));
    expect(remove).toHaveBeenCalledOnce();
  });

  it("orders rooms by message activity rather than selection or input order", () => {
    const rooms = [
      {
        slug: "first",
        name: "First",
        theme: "casual",
        selected: true,
        visitedAt: "2026-01-03T00:00:00.000Z",
        lastActivityAt: "2026-01-01T00:00:00.000Z",
        onOpen: () => {},
        onRemove: () => {},
      },
      {
        slug: "second",
        name: "Second",
        theme: "casual",
        selected: false,
        visitedAt: "2026-01-01T00:00:00.000Z",
        lastActivityAt: "2026-01-02T00:00:00.000Z",
        onOpen: () => {},
        onRemove: () => {},
      },
      {
        slug: "empty",
        name: "Empty",
        theme: "casual",
        selected: false,
        visitedAt: "2026-01-05T00:00:00.000Z",
        lastActivityAt: undefined,
        onOpen: () => {},
        onRemove: () => {},
      },
    ];
    const panel = (items: typeof rooms) => (
      <RoomPanel
        mode="chats"
        roomHistory={items}
        members={[]}
        selfGuestId="admin"
        threads={[]}
        onOpen={() => {}}
        onSetMuted={() => {}}
        blockedIds={[]}
        blockedByIds={[]}
        onSetBlocked={() => {}}
        onOpenFavorite={() => {}}
      />
    );
    const { rerender } = render(panel(rooms));
    const first = () =>
      screen.getByRole("button", { name: /^Current chatFirst$/ });
    const second = () => screen.getByRole("button", { name: /^Second/ });
    const empty = () => screen.getByRole("button", { name: /^Empty/ });
    expect(
      second().compareDocumentPosition(first()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      first().compareDocumentPosition(empty()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    rerender(
      panel([
        { ...rooms[0]!, lastActivityAt: "2026-01-04T00:00:00.000Z" },
        rooms[1]!,
        rooms[2]!,
      ]),
    );
    expect(
      first().compareDocumentPosition(second()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("shows bounded room unread counts and excludes muted rooms from the unread filter", async () => {
    const visit = new Date().toISOString();
    render(
      <RoomPanel
        mode="chats"
        roomHistory={[
          {
            slug: "one",
            name: "One",
            theme: "casual",
            selected: false,
            visitedAt: visit,
            unread: 5,
            onOpen: () => {},
            onRemove: () => {},
          },
          {
            slug: "two",
            name: "Two",
            theme: "casual",
            selected: false,
            visitedAt: visit,
            unread: 6,
            memberCount: 0,
            onOpen: () => {},
            onRemove: () => {},
          },
          {
            slug: "three",
            name: "Three",
            theme: "casual",
            selected: false,
            visitedAt: visit,
            unread: 1,
            onOpen: () => {},
            onRemove: () => {},
          },
          {
            slug: "muted",
            name: "Muted",
            theme: "casual",
            selected: false,
            visitedAt: visit,
            unread: 6,
            muted: true,
            onOpen: () => {},
            onRemove: () => {},
          },
          {
            slug: "read",
            name: "Read",
            theme: "casual",
            selected: false,
            visitedAt: visit,
            unread: 0,
            onOpen: () => {},
            onRemove: () => {},
          },
        ]}
        members={[]}
        selfGuestId="admin"
        threads={[]}
        onOpen={() => {}}
        onSetMuted={() => {}}
        blockedIds={[]}
        blockedByIds={[]}
        onSetBlocked={() => {}}
        onOpenFavorite={() => {}}
      />,
    );
    expect(screen.getByText("5")).toBeVisible();
    expect(screen.getByText("5+")).toBeVisible();
    const singleUnread = screen.getByRole("button", {
      name: /unread messageThree/,
    });
    expect(singleUnread).toHaveClass("unread");
    expect(within(singleUnread).queryByText("1")).toBeNull();
    expect(
      screen.getByRole("button", { name: /unread messagesTwo/ }),
    ).toHaveAccessibleDescription("More than 5 unread messages");
    expect(
      screen.getByRole("button", { name: /unread messagesTwo/ }),
    ).toHaveTextContent("0 here");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Unread" }));
    expect(
      screen.getByRole("button", { name: /unread messagesOne/ }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /unread messagesTwo/ }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /unread messageThree/ }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Muted/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Read/ })).toBeNull();
  });

  it("shows simulated conversation previews and the current room's activity", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    const ada = {
      guestId: "fake-ada",
      nickname: "Ada",
      role: "member" as const,
    };
    simulation.setPeople([ada]);
    await simulation.request({
      action: "introduction",
      target: simulation.targetFor(ada.guestId)!,
      text: "Hello Ada",
    });
    render(
      <MemberFeaturesProvider token={null} simulation={simulation}>
        <RoomPanel
          mode="chats"
          currentRoom={{
            name: "Test lab",
            theme: "casual",
            selected: true,
            lastWroteAt: new Date().toISOString(),
            onOpen: () => {},
          }}
          members={[ada]}
          selfGuestId="admin"
          threads={[]}
          onOpen={() => {}}
          onSetMuted={() => {}}
          blockedIds={[]}
          blockedByIds={[]}
          onSetBlocked={() => {}}
          onOpenFavorite={() => {}}
        />
      </MemberFeaturesProvider>,
    );
    expect(await screen.findByText("You: Hello Ada")).toBeVisible();
    expect(screen.getByText("You wrote now")).toBeVisible();
    expect(screen.getByText(/1 here/)).toBeVisible();
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + 1_000);
      act(() => simulation.trigger("accept", simulation.people[0].id, ""));
      expect(await screen.findByText("Ada accepted the request")).toBeVisible();
      vi.setSystemTime(Date.now() + 1_000);
      act(() =>
        simulation.trigger(
          "receive-message",
          simulation.people[0].id,
          "Hello back",
        ),
      );
      expect(await screen.findByText("Hello back")).toBeVisible();
      expect(screen.queryByText("Ada accepted the request")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("hides a private preview at its server-adjusted expiry deadline", () => {
    vi.useFakeTimers();
    try {
      const now = Date.now();
      render(
        <PersonListRow
          person={{
            guestId: "ada",
            nickname: "Ada",
            role: "guest",
            avatar: "other",
          }}
          onMessage={() => {}}
          clockOffset={5_000}
          chatPreviews={[
            {
              text: "Earlier",
              own: false,
              sentAt: new Date(now - 1_000).toISOString(),
            },
            {
              text: "Temporary",
              own: false,
              sentAt: new Date(now).toISOString(),
              expiresAt: new Date(now + 6_000).toISOString(),
            },
          ]}
        />,
      );
      expect(screen.getByText("Temporary")).toBeVisible();
      act(() => vi.advanceTimersByTime(1_000));
      expect(screen.queryByText("Temporary")).toBeNull();
      expect(screen.getByText("Earlier")).toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });

  it("marks favorites with a yellow star in every people filter", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    const ada = {
      guestId: "fake-ada",
      nickname: "Ada",
      role: "member" as const,
    };
    simulation.setPeople([ada]);
    await simulation.request({
      action: "favorite",
      target: simulation.targetFor(ada.guestId)!,
    });
    render(
      <MemberFeaturesProvider token={null} simulation={simulation}>
        <RoomPanel
          members={[ada]}
          selfGuestId="admin"
          threads={[]}
          onOpen={() => {}}
          onSetMuted={() => {}}
          blockedIds={[]}
          blockedByIds={[]}
          onSetBlocked={() => {}}
          onOpenFavorite={() => {}}
        />
      </MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    for (const name of ["All", "In room", "Favorites"]) {
      await user.click(screen.getByRole("button", { name }));
      const row = (
        await screen.findByRole("button", { name: "Message Ada" })
      ).closest("li")!;
      const star = await within(row).findByTitle("Favorite");
      expect(star.querySelector("svg")).toHaveClass(
        "text-yellow-400",
        "fill-yellow-400",
      );
      expect(within(star).getByText("Favorite")).toHaveClass("sr-only");
    }
  });

  it.each([false, true])(
    "keeps blocked-person favorite actions consistent with the profile (favorite: %s)",
    async (favorite) => {
      const simulation = createMemberSimulation(
        { guestId: "admin", nickname: "Admin" },
        "Demo",
      );
      const ada = {
        guestId: "fake-ada",
        nickname: "Ada",
        role: "member" as const,
      };
      simulation.setPeople([ada]);
      const target = simulation.targetFor(ada.guestId)!;
      if (favorite) await simulation.request({ action: "favorite", target });
      await simulation.request({ action: "block", target });
      const open = vi.fn();
      render(
        <MemberFeaturesProvider token={null} simulation={simulation}>
          <RoomPanel
            members={[ada]}
            selfGuestId="admin"
            threads={[]}
            onOpen={open}
            onSetMuted={() => {}}
            blockedIds={[]}
            blockedByIds={[]}
            onSetBlocked={() => {}}
            onOpenFavorite={() => {}}
          />
        </MemberFeaturesProvider>,
      );
      const user = userEvent.setup();
      await user.click(blockedFilter());
      const message = await screen.findByRole("button", {
        name: "Message Ada",
      });
      expect(message).toBeEnabled();
      await user.click(message);
      expect(open).toHaveBeenCalledWith(expect.objectContaining(ada));
      await user.click(
        await screen.findByRole("button", { name: "Actions for Ada" }),
      );
      expect(
        screen.queryByRole("menuitem", { name: "Add favorite" }),
      ).toBeNull();
      expect(
        screen.queryByRole("menuitem", { name: "Remove favorite" }),
      ).toBeNull();
      expect(screen.getByRole("menuitem", { name: "Unblock" })).toBeVisible();
      await user.click(screen.getByRole("menuitem", { name: "View profile" }));
      const profile = await screen.findByRole("dialog", {
        name: "Ada",
      });
      const notice = Array.from(
        (await within(profile).findByRole("alert")).querySelectorAll("p"),
        (paragraph) => paragraph.textContent,
      );
      expect(notice).toContain("Messages and reactions are unavailable.");
      expect(
        await within(profile).findByRole("button", {
          name: "View private chat",
        }),
      ).toBeEnabled();
      await user.click(
        await within(profile).findByRole("button", { name: "Actions for Ada" }),
      );
      expect(
        screen.queryByRole("menuitem", { name: "Add favorite" }),
      ).toBeNull();
      expect(
        screen.queryByRole("menuitem", { name: "Remove favorite" }),
      ).toBeNull();
      expect(screen.getByRole("menuitem", { name: "Unblock" })).toBeVisible();
      expect(
        await screen.findByRole("menuitem", { name: "Report person" }),
      ).toBeVisible();
      expect(simulation.people[0].favorite).toBe(false);
      await user.keyboard("{Escape}");
      await user.click(
        within(profile).getByRole("button", { name: "View private chat" }),
      );
      expect(
        await screen.findByRole("log", { name: "Private chat with Ada" }),
      ).toBeVisible();
      expect(
        Array.from(
          (await screen.findByRole("alert")).querySelectorAll("p"),
          (paragraph) => paragraph.textContent,
        ),
      ).toEqual(notice);
    },
  );

  it("reports a person from their profile and offers the same report withdrawal as the sidebar", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    const ada = {
      guestId: "fake-ada",
      nickname: "Ada",
      role: "member" as const,
    };
    simulation.setPeople([ada]);
    render(
      <MemberFeaturesProvider token={null} simulation={simulation}>
        <RoomPanel
          members={[ada]}
          selfGuestId="admin"
          threads={[]}
          onOpen={() => {}}
          onSetMuted={() => {}}
          blockedIds={[]}
          blockedByIds={[]}
          onSetBlocked={() => {}}
          onOpenFavorite={() => {}}
        />
      </MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Actions for Ada" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "View profile" }));
    const profile = await screen.findByRole("dialog", {
      name: "Ada",
    });
    await user.click(
      await within(profile).findByRole("button", { name: "Actions for Ada" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Report person" }),
    );
    const report = await screen.findByRole("dialog", {
      name: "Report about Ada",
    });
    const request = simulation.request;
    const fail = vi
      .spyOn(simulation, "request")
      .mockImplementation(async (command, signal) => {
        if (command.action === "report-person") throw new Error("unavailable");
        return request(command, signal);
      });
    await user.click(
      within(report).getByRole("button", { name: "Report and block" }),
    );
    expect(await within(report).findByRole("alert")).toBeVisible();
    expect(simulation.people[0].blocked).toBe(false);
    fail.mockRestore();
    await user.click(
      within(report).getByRole("button", { name: "Report and block" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Report about Ada" }),
      ).toBeNull(),
    );
    expect(within(profile).getByText("Blocked").parentElement).toHaveClass(
      "text-red-300",
    );
    const reportedBadge = await within(profile).findByRole("button", {
      name: "Reported",
    });
    expect(reportedBadge).toHaveClass("text-amber-300");
    expect(profile).toHaveTextContent("You have reported and blocked Ada.");
    expect(profile).toHaveTextContent(
      "Messages and reactions are unavailable.",
    );
    expect(profile).not.toHaveTextContent(
      "You cannot message Ada unless they allow it.",
    );
    expect(
      within(profile).getByRole("button", { name: "View private chat" }),
    ).toBeEnabled();
    expect(
      within(profile).getByRole("button", { name: "View report" }),
    ).toBeEnabled();
    expect(
      within(profile).getByRole("button", { name: "View private chat" })
        .parentElement,
    ).toBe(
      within(profile).getByRole("button", { name: "View report" })
        .parentElement,
    );
    await user.click(
      within(profile).getByRole("button", { name: "Actions for Ada" }),
    );
    expect(screen.queryByRole("menuitem", { name: "Add favorite" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Unblock" })).toBeNull();
    expect(
      await screen.findByRole("menuitem", { name: "View report" }),
    ).toBeVisible();
    await user.keyboard("{Escape}");
    await user.click(
      within(profile).getByRole("button", { name: "View report" }),
    );
    const details = await screen.findByRole("dialog", {
      name: "Report about Ada",
    });
    await user.click(
      within(details).getByRole("button", { name: "Withdraw report" }),
    );
    await user.click(
      within(details).getByRole("button", { name: "Withdraw and unblock" }),
    );
    await waitFor(() => expect(simulation.people[0].blocked).toBe(false));
    await waitFor(() =>
      expect(within(profile).queryByText("Blocked")).toBeNull(),
    );
    expect(within(profile).queryByText("Reported")).toBeNull();
    expect(profile).not.toHaveTextContent("Withdraw your report");
  });

  it("shows staff their own reports even after their former expiry", async () => {
    const now = Date.now();
    const target = "11111111-1111-1111-1111-111111111111";
    const request = vi.fn(async (command: MemberCommand) => {
      if (command.action !== "person-reports") throw new Error("unavailable");
      return {
        kind: "person-reports" as const,
        reports:
          command.page === 1
            ? [
                {
                  target,
                  nickname: "Ada",
                  reason: "harassment" as const,
                  note: "A private explanation",
                  reportedAt: new Date(now - 1000).toISOString(),
                  expiresAt: new Date(now + 60000).toISOString(),
                },
                {
                  target,
                  nickname: "Ada",
                  reason: "spam" as const,
                  note: "Expired report",
                  reportedAt: new Date(now - 120000).toISOString(),
                  expiresAt: new Date(now - 1000).toISOString(),
                },
              ]
            : [
                {
                  target,
                  nickname: "Ada",
                  reason: "spam" as const,
                  note: "Another report",
                  reportedAt: new Date(now - 2000).toISOString(),
                  expiresAt: new Date(now + 60000).toISOString(),
                },
              ],
        nextPage: command.page === 1,
        now,
      };
    });
    render(
      <RoomPanel
        members={[{ guestId: target, nickname: "Ada", role: "guest" }]}
        selfGuestId="admin"
        threads={[]}
        onOpen={() => {}}
        onSetMuted={() => {}}
        blockedIds={[target]}
        blockedByIds={[]}
        onSetBlocked={() => {}}
        onOpenFavorite={() => {}}
        staffReportRequest={request}
      />,
    );
    const user = userEvent.setup();
    await user.click(blockedFilter());
    await user.click(screen.getByRole("button", { name: "Actions for Ada" }));
    await user.click(
      await screen.findByRole("menuitem", { name: "View report" }),
    );
    const details = screen.getByRole("dialog", {
      name: "Report about Ada",
    });
    expect(within(details).getByText("A private explanation")).toBeVisible();
    expect(within(details).getByText("Another report")).toBeVisible();
    expect(within(details).getByText(/Reported for: Harassment/)).toBeVisible();
    expect(within(details).getByText("Expired report")).toBeVisible();
    expect(request).toHaveBeenCalledWith(
      { action: "person-reports", page: 1 },
      expect.any(AbortSignal),
    );
    expect(request).toHaveBeenCalledWith(
      { action: "person-reports", page: 2 },
      expect.any(AbortSignal),
    );
  });

  it("allows opening an existing live chat when the person is blocked and offline", async () => {
    const open = vi.fn();
    const person = {
      guestId: "guest-ada",
      nickname: "Ada",
      role: "guest" as const,
      avatar: "other" as const,
    };
    render(
      <RoomPanel
        members={[]}
        selfGuestId="admin"
        threads={[{ ...person, entries: [], unread: 0, present: false }]}
        onOpen={open}
        onSetMuted={() => {}}
        blockedIds={[person.guestId]}
        blockedByIds={[]}
        onSetBlocked={() => {}}
        onOpenFavorite={() => {}}
      />,
    );
    const user = userEvent.setup();
    await user.click(blockedFilter());
    await user.click(screen.getByRole("button", { name: "Message Ada" }));
    expect(open).toHaveBeenCalledWith(expect.objectContaining(person));
  });

  it("shows an offline reported person as blocked", async () => {
    const now = Date.now();
    const request = vi.fn(async () => ({
      kind: "person-reports" as const,
      reports: [
        {
          target: "11111111-1111-1111-1111-111111111111",
          nickname: "Ada",
          reason: "spam" as const,
          note: "Details",
          reportedAt: new Date(now - 1000).toISOString(),
          expiresAt: new Date(now + 60000).toISOString(),
        },
      ],
      nextPage: false,
      now,
    }));
    render(
      <RoomPanel
        members={[]}
        selfGuestId="admin"
        threads={[]}
        onOpen={() => {}}
        onSetMuted={() => {}}
        blockedIds={[]}
        blockedByIds={[]}
        onSetBlocked={() => {}}
        onOpenFavorite={() => {}}
        staffReportRequest={request}
      />,
    );
    const user = userEvent.setup();
    await user.click(blockedFilter());
    expect(
      await screen.findByRole("button", { name: "Actions for Ada" }),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "All" }));
    expect(screen.queryByRole("button", { name: "Message Ada" })).toBeNull();
    await user.click(blockedFilter());
    await user.click(
      await screen.findByRole("button", { name: "Actions for Ada" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "View report" }));
    expect(screen.getByText("Details")).toBeVisible();
    expect(screen.getByTitle("Blocked")).toBeVisible();
    expect(screen.getByTitle("You reported this person")).toBeVisible();
  });

  it("shows blocked people only in their filter and removes their favorite", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    const people = ["Regular", "Favorite", "Blocked"].map((nickname) => ({
      guestId: `fake-${nickname.toLowerCase()}`,
      nickname,
      role: "member" as const,
    }));
    simulation.setPeople(people);
    const favorite = simulation.targetFor("fake-favorite")!;
    const blocked = simulation.targetFor("fake-blocked")!;
    await simulation.request({ action: "favorite", target: favorite });
    await simulation.request({ action: "favorite", target: blocked });
    await simulation.request({ action: "block", target: blocked });
    render(
      <MemberFeaturesProvider token={null} simulation={simulation}>
        <RoomPanel
          members={people}
          selfGuestId="admin"
          threads={[]}
          onOpen={() => {}}
          onSetMuted={() => {}}
          blockedIds={[]}
          blockedByIds={[]}
          onSetBlocked={() => {}}
          onOpenFavorite={() => {}}
        />
      </MemberFeaturesProvider>,
    );
    const list = screen.getByRole("list", { name: "People" });
    await waitFor(() =>
      expect(
        within(list).getByRole("heading", { name: "Favorites" }),
      ).toBeVisible(),
    );
    expect(
      within(list).getByRole("heading", { name: "Favorites" }).closest("li"),
    ).toHaveClass("pt-4");
    const user = userEvent.setup();
    expect(
      within(list).queryByRole("button", { name: "Message Blocked" }),
    ).toBeNull();
    expect(within(list).getAllByTestId("person-row")).toHaveLength(2);
    const favoriteRow = within(list)
      .getByRole("button", { name: "Message Favorite" })
      .closest("li");
    expect(favoriteRow?.querySelector("p")).toBeNull();
    expect(
      within(list)
        .getAllByTestId("person-row")
        .map((row) =>
          within(row)
            .getByRole("button", { name: /^Message / })
            .getAttribute("aria-label"),
        ),
    ).toEqual(["Message Regular", "Message Favorite"]);
    for (const name of ["In room", "Chats", "Favorites"]) {
      await user.click(screen.getByRole("button", { name }));
      expect(
        within(list).queryByRole("button", { name: "Message Blocked" }),
      ).toBeNull();
      expect(
        within(list).queryByRole("heading", { name: "Blocked & reported" }),
      ).toBeNull();
    }
    await user.click(blockedFilter());
    expect(within(list).getAllByTestId("person-row")).toHaveLength(1);
    expect(
      within(list).getByRole("button", { name: "Message Blocked" }),
    ).toBeVisible();
    await user.click(
      within(list).getByRole("button", { name: "Actions for Blocked" }),
    );
    expect(
      screen.queryByRole("menuitem", { name: "Remove favorite" }),
    ).toBeNull();
    await user.click(screen.getByRole("menuitem", { name: "Unblock" }));
    await waitFor(() =>
      expect(
        within(list).queryByRole("heading", { name: "Blocked & reported" }),
      ).toBeNull(),
    );
    expect(within(list).queryByTestId("person-row")).toBeNull();
    await user.click(screen.getByRole("button", { name: "All" }));
    expect(within(list).getAllByTestId("person-row")).toHaveLength(3);
    await user.click(screen.getByRole("button", { name: "Favorites" }));
    expect(within(list).getAllByTestId("person-row")).toHaveLength(1);
    expect(
      within(list).queryByRole("button", { name: "Message Blocked" }),
    ).toBeNull();
  });

  it("groups requests, waiting introductions and chats ahead of favorites", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    const people = [
      "Regular",
      "Incoming",
      "Waiting",
      "Chatting",
      "Favorite",
      "Blocked",
    ].map((nickname) => ({
      guestId: `fake-${nickname.toLowerCase()}`,
      nickname,
      role: "member" as const,
    }));
    simulation.setPeople(people);
    const target = (name: string) => simulation.targetFor(`fake-${name}`)!;
    await simulation.request({
      action: "favorite",
      target: target("incoming"),
    });
    await simulation.request({
      action: "favorite",
      target: target("favorite"),
    });
    await simulation.request({ action: "favorite", target: target("blocked") });
    simulation.trigger("receive-introduction", target("incoming"), "Hello");
    await simulation.request({
      action: "introduction",
      target: target("waiting"),
      text: "Hello",
    });
    await simulation.request({
      action: "introduction",
      target: target("chatting"),
      text: "Hello",
    });
    simulation.trigger("accept", target("chatting"), "");
    await simulation.request({ action: "block", target: target("blocked") });
    const guest = {
      guestId: "guest-offline",
      nickname: "Offline",
      role: "guest" as const,
      avatar: "other" as const,
    };
    render(
      <MemberFeaturesProvider token={null} simulation={simulation}>
        <RoomPanel
          members={people}
          selfGuestId="admin"
          threads={[
            { ...guest, entries: [], unread: 0, present: false },
            {
              ...people[5],
              avatar: "other",
              entries: [],
              unread: 0,
              present: true,
            },
          ]}
          onOpen={() => {}}
          onSetMuted={() => {}}
          blockedIds={[]}
          blockedByIds={[]}
          onSetBlocked={() => {}}
          onOpenFavorite={() => {}}
        />
      </MemberFeaturesProvider>,
    );
    const list = screen.getByRole("list", { name: "People" });
    const headingRow = (heading: string) =>
      within(list).getByRole("heading", { name: heading }).closest("li")!;
    await waitFor(() =>
      expect(
        within(list).getByRole("heading", { name: "Requests from others" }),
      ).toBeVisible(),
    );
    const user = userEvent.setup();
    for (const [heading, person] of [
      ["Requests from others", "Incoming"],
      ["Requests you sent", "Waiting"],
      ["Accepted chats", "Chatting"],
      ["Other conversations", "Offline"],
      ["Favorites", "Favorite"],
    ]) {
      expect(
        within(headingRow(heading)).getByRole("button", {
          name: `Message ${person}`,
        }),
      ).toBeVisible();
    }
    expect(within(list).getAllByTestId("person-row")).toHaveLength(6);
    const offline = within(list)
      .getByRole("button", { name: "Message Offline" })
      .closest("li")!;
    expect(within(offline).queryByText("Not in this room")).toBeNull();
    expect(within(list).queryByText(/Not in this room/)).toBeNull();

    await act(async () => {
      await simulation.request({
        action: "accept",
        target: target("incoming"),
      });
    });
    await waitFor(() =>
      expect(
        within(list).queryByRole("heading", { name: "Requests from others" }),
      ).toBeNull(),
    );
    expect(
      within(headingRow("Accepted chats")).getByRole("button", {
        name: "Message Incoming",
      }),
    ).toBeVisible();
    act(() => simulation.trigger("accept", target("waiting"), ""));
    await waitFor(() =>
      expect(
        within(list).queryByRole("heading", { name: "Requests you sent" }),
      ).toBeNull(),
    );
    const waiting = within(list)
      .getByRole("button", { name: "Message Waiting" })
      .closest("li")!;
    expect(waiting.previousElementSibling).toBe(headingRow("Accepted chats"));
    expect(within(list).getAllByTestId("person-row")).toHaveLength(6);
    await user.click(screen.getByRole("button", { name: "Chats" }));
    expect(within(list).getAllByTestId("person-row")).toHaveLength(4);
    expect(
      within(list).queryByRole("button", { name: "Message Blocked" }),
    ).toBeNull();
    await user.click(screen.getByRole("button", { name: "Favorites" }));
    expect(within(list).getAllByTestId("person-row")).toHaveLength(2);
    expect(
      within(headingRow("Accepted chats")).getByRole("button", {
        name: "Message Incoming",
      }),
    ).toBeVisible();
    expect(
      within(list).queryByRole("button", { name: "Message Blocked" }),
    ).toBeNull();
    await user.click(blockedFilter());
    expect(within(list).getAllByTestId("person-row")).toHaveLength(1);
    expect(
      within(headingRow("Blocked & reported")).getByRole("button", {
        name: "Message Blocked",
      }),
    ).toBeVisible();
  });

  it("shows a live-only blocked person after they leave and allows unblocking", async () => {
    const person = {
      guestId: "guest-ada",
      nickname: "Ada",
      role: "guest" as const,
      avatar: "other" as const,
    };
    const setBlocked = vi.fn(async () => ({ ok: true as const }));
    render(
      <RoomPanel
        members={[]}
        selfGuestId="admin"
        threads={[]}
        onOpen={() => {}}
        onSetMuted={() => {}}
        blockedIds={[person.guestId]}
        blockedPeople={[person]}
        blockedByIds={[]}
        onSetBlocked={setBlocked}
        onOpenFavorite={() => {}}
      />,
    );
    const user = userEvent.setup();
    await user.click(blockedFilter());
    const list = screen.getByRole("list", { name: "People" });
    await user.click(
      within(list).getByRole("button", { name: "Actions for Ada" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Unblock" }));
    await waitFor(() =>
      expect(setBlocked).toHaveBeenCalledWith("guest-ada", false),
    );
  });

  it("shows a person once across room, chats and favorites, and filters and unblocks them", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    const people = [
      { guestId: "fake-ada", nickname: "Ada", role: "member" as const },
      { guestId: "fake-other", nickname: "Ada", role: "member" as const },
    ];
    simulation.setPeople(people);
    const target = simulation.targetFor("fake-ada")!;
    await simulation.request({ action: "favorite", target });
    await simulation.request({ action: "introduction", target, text: "Hello" });
    render(
      <MemberFeaturesProvider token={null} simulation={simulation}>
        <RoomPanel
          members={people}
          selfGuestId="admin"
          threads={[]}
          onOpen={() => {}}
          onSetMuted={() => {}}
          blockedIds={[]}
          blockedByIds={[]}
          onSetBlocked={() => {}}
          onOpenFavorite={() => {}}
        />
      </MemberFeaturesProvider>,
    );
    const list = screen.getByRole("list", { name: "People" });
    await waitFor(() =>
      expect(within(list).getByText("Requests you sent")).toBeVisible(),
    );
    expect(within(list).getAllByTestId("person-row")).toHaveLength(2);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Favorites" }));
    expect(within(list).getAllByTestId("person-row")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Chats" }));
    expect(within(list).getAllByTestId("person-row")).toHaveLength(1);
    await user.click(
      within(list).getByRole("button", { name: /^Actions for Ada/ }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Block" }));
    await user.click(blockedFilter());
    await waitFor(() =>
      expect(within(list).getAllByTestId("person-row")).toHaveLength(1),
    );
    await user.click(
      within(list).getByRole("button", { name: /^Actions for Ada/ }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Unblock" }));
    await waitFor(() =>
      expect(within(list).queryByTestId("person-row")).toBeNull(),
    );
  });

  it("reports and blocks a person without sharing a message, and retries failures", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    const people = [
      { guestId: "fake-ada", nickname: "Ada", role: "member" as const },
      {
        guestId: "fake-mod",
        nickname: "Moderator",
        role: "moderator" as const,
      },
    ];
    simulation.setPeople(people);
    const request = simulation.request;
    let fail = true;
    let failWithdrawal = true;
    simulation.request = vi.fn(async (command, signal) => {
      if (command.action === "report-person" && fail)
        throw new Error("unavailable");
      if (command.action === "withdraw-person-report" && failWithdrawal)
        throw new Error("unavailable");
      return request(command, signal);
    });
    render(
      <MemberFeaturesProvider token={null} simulation={simulation}>
        <RoomPanel
          members={people}
          selfGuestId="admin"
          threads={[]}
          onOpen={() => {}}
          onSetMuted={() => {}}
          blockedIds={[]}
          blockedByIds={[]}
          onSetBlocked={() => {}}
          onOpenFavorite={() => {}}
        />
      </MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    const list = screen.getByRole("list", { name: "People" });
    const moderator = within(list)
      .getByRole("button", { name: "Message Moderator" })
      .closest("li")!;
    expect(
      within(moderator).queryByRole("button", { name: /Actions/ }),
    ).toBeVisible();
    await user.click(
      within(list).getByRole("button", { name: "Actions for Ada" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Report person" }));
    const dialog = screen.getByRole("dialog", { name: "Report about Ada" });
    expect(
      within(dialog).queryByText(/reported message is included/i),
    ).toBeNull();
    await user.click(within(dialog).getByRole("radio", { name: "Spam" }));
    await user.type(
      within(dialog).getByRole("textbox", {
        name: "Additional details (optional)",
      }),
      "Repeated advertisements",
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Report and block" }),
    );
    expect(await within(dialog).findByRole("alert")).toBeVisible();
    fail = false;
    await user.click(
      within(dialog).getByRole("button", { name: "Report and block" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Report about Ada" }),
      ).toBeNull(),
    );
    const calls = vi
      .mocked(simulation.request)
      .mock.calls.filter(([command]) => command.action === "report-person");
    expect(calls).toHaveLength(2);
    expect(calls[0][0]).toEqual(calls[1][0]);
    await user.click(blockedFilter());
    await waitFor(() =>
      expect(
        within(list).getByRole("button", { name: "Message Ada" }),
      ).toBeVisible(),
    );
    expect(screen.queryByText(/Report submitted/)).toBeNull();
    expect(within(list).getByTitle("Blocked")).toBeInTheDocument();
    await user.click(
      within(list).getByRole("button", { name: "Actions for Ada" }),
    );
    const reportAction = await screen.findByRole("menuitem", {
      name: "View report",
    });
    expect(screen.queryByRole("menuitem", { name: "Block" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Unblock" })).toBeNull();
    expect(
      screen.queryByRole("menuitem", { name: "Report person" }),
    ).toBeNull();
    await expect(
      simulation.request({
        action: "unblock",
        target: simulation.targetFor("fake-ada")!,
      }),
    ).rejects.toThrow("person_report_active");
    await user.click(reportAction);
    const details = screen.getByRole("dialog", {
      name: "Report about Ada",
    });
    expect(within(details).getByText("Reported for: Spam")).toBeVisible();
    expect(within(details).getByText("Repeated advertisements")).toBeVisible();
    await user.click(
      within(details).getByRole("button", { name: "Withdraw report" }),
    );
    await user.click(
      within(details).getByRole("button", { name: "Withdraw and unblock" }),
    );
    expect(await within(details).findByRole("alert")).toBeVisible();
    expect(within(list).getByTitle("Blocked")).toBeVisible();
    failWithdrawal = false;
    await user.click(
      within(details).getByRole("button", { name: "Withdraw and unblock" }),
    );
    await waitFor(() =>
      expect(within(list).queryByTitle("Blocked")).toBeNull(),
    );
    expect(
      await simulation.request({ action: "person-reports", page: 1 }),
    ).toMatchObject({
      kind: "person-reports",
      reports: [],
    });
  });
});

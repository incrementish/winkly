import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { MotionGlobalConfig } from "motion/react";

import { saveModerator, saveSession } from "./session";
import {
  setup,
  stubRooms,
  message,
  fillBox,
  openMessageMenu,
} from "./test/app";
import { FakeSocket, makeFakeServer } from "./test/fakeSocket";
import {
  lobby,
  person as personElements,
  sidebar as sidebarElements,
} from "./test/elements";

beforeEach(() => {
  stubRooms();
});

function stubLogin(token: string, name: string) {
  const backend = globalThis.fetch;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) =>
      url.endsWith("/api/session/start") || url.endsWith("/api/session/renew")
        ? {
            ok: true,
            status: 200,
            json: async () => ({
              kind: "moderator",
              token,
              name,
              expiresAt: Date.now() + 3_600_000,
            }),
          }
        : url.endsWith("/moderator/login")
          ? {
              ok: true,
              status: 200,
              json: async () => ({
                token,
                name,
                role: "moderator",
                expiresAt: Date.now() + 3_600_000,
              }),
            }
          : url.endsWith("/api/session/end")
            ? Response.json({ ok: true })
            : backend(url, init),
    ),
  );
}

function memberDataRequests() {
  return vi.mocked(fetch).mock.calls.flatMap(([url, init]) => {
    if (!String(url).endsWith("/members") || typeof init?.body !== "string")
      return [];
    const command = JSON.parse(init.body) as {
      action: string;
      target?: string;
    };
    return ["profile", "gallery", "save-profile", "conversation"].includes(
      command.action,
    )
      ? [command]
      : [];
  });
}

// Signing in leaves the moderator in the lobby, connected.
async function signIn(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: "Sign in" }));
  await user.type(
    await screen.findByLabelText("Username or email"),
    "ada@example.com",
  );
  await user.type(screen.getByLabelText("Password"), "correct horse");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
}

async function signInAndJoin(user: ReturnType<typeof userEvent.setup>) {
  await signIn(user);
  await user.click(await screen.findByRole(...lobby.join("General")));
}

async function openTools(
  user: ReturnType<typeof userEvent.setup>,
  sections?: readonly string[],
) {
  const toggle = await screen.findByRole("button", { name: "Admin tools" });
  if (toggle.getAttribute("aria-expanded") !== "true") await user.click(toggle);
  const panel = await screen.findByRole("region", { name: "Admin tools" });
  for (const section of panel.querySelectorAll("details")) {
    const summary = section.querySelector("summary");
    if (sections && !sections.includes(summary?.textContent?.trim() ?? ""))
      continue;
    if (!section.open && summary) await user.click(summary);
  }
}

// Into the test lab from the header.
async function enterTestLab(user: ReturnType<typeof userEvent.setup>) {
  await signIn(user);
  await user.click(
    await screen.findByRole("link", { name: "Join Testing room" }),
  );
  await screen.findByRole("log", { name: "Testing room" });
}

describe("the admin's rooms", () => {
  it("opens home from a simulated member chat without leaving the room", async () => {
    stubLogin("admin-token", "Ada Admin");
    saveSession({ nickname: "Ada Admin", token: "admin-token" });
    window.history.replaceState(null, "", "/rooms/admin-lab");
    const server = makeFakeServer({
      others: [{ guestId: "fake-ida", nickname: "Ida", role: "member" }],
    });
    const { user } = setup(server);
    await screen.findByRole("log", { name: "Testing room" });
    await user.click(screen.getByRole("button", { name: "Show room members" }));
    await user.click(
      within(
        screen.getByRole("complementary", { name: "People in this room" }),
      ).getByRole(...personElements.message("Ida")),
    );
    await screen.findByRole(...personElements.privateLog("Ida"));

    const column = document.querySelector<HTMLElement>("[data-chat-view]")!;
    const previous = MotionGlobalConfig.skipAnimations;
    MotionGlobalConfig.skipAnimations = false;
    try {
      fireEvent.click(screen.getByRole("link", { name: "Winkly home" }));
      expect(
        column.querySelector('[aria-label="Private chat with Ida"]'),
      ).not.toBeNull();
      expect(
        column
          .querySelector('[aria-label="Testing room"]')
          ?.closest("[hidden]"),
      ).not.toBeNull();
      await waitFor(
        () =>
          expect(
            column.querySelector('[aria-label="Private chat with Ida"]'),
          ).toBeNull(),
        { timeout: 5000 },
      );
      await waitFor(
        () => expect(screen.getByRole(...lobby.rooms())).toBeVisible(),
        { timeout: 6000 },
      );
      expect(window.location.pathname).toBe("/");
      expect(server.latest.emittedEvents("room:leave")).toEqual([]);
    } finally {
      MotionGlobalConfig.skipAnimations = previous;
    }
  });

  it("returns from a simulated member chat opened from the room", async () => {
    stubLogin("admin-token", "Ada Admin");
    saveSession({ nickname: "Ada Admin", token: "admin-token" });
    window.history.replaceState(null, "", "/rooms/admin-lab");
    const server = makeFakeServer({
      others: [{ guestId: "fake-ida", nickname: "Ida", role: "member" }],
    });
    const { user } = setup(server);
    await screen.findByRole("log", { name: "Testing room" });
    const showPeople = screen.getByRole("button", {
      name: "Show room members",
    });
    await user.click(showPeople);
    await user.click(
      within(
        screen.getByRole("complementary", { name: "People in this room" }),
      ).getByRole(...personElements.message("Ida")),
    );
    await screen.findByRole(...personElements.privateLog("Ida"));
    await user.click(screen.getByRole("button", { name: "Back to room" }));
    expect(screen.getByRole("log", { name: "Testing room" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Show room members" }));
    const members = within(
      screen.getByRole("complementary", { name: "People in this room" }),
    );
    await user.click(members.getByRole(...personElements.actions("Ida")));
    await user.click(
      await screen.findByRole("menuitem", { name: "View profile" }),
    );
    const profile = await screen.findByRole("dialog", { name: "Ida" });
    await user.click(
      within(profile).getByRole("button", { name: "Private chat" }),
    );
    await screen.findByRole(...personElements.privateLog("Ida"));
    expect(screen.getByRole("button", { name: "Back to room" })).toBeVisible();
  });

  it("renders adjacent test-room messages using their saved moderator styling, including search", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    const author = {
      roomSlug: "admin-lab",
      guestId: "mod-other",
      nickname: "Other Admin",
      role: "moderator",
    };
    server.acks["room:join"] = () => ({
      ok: true,
      history: [
        {
          ...message({ ...author, text: "Example ordinary" }),
          moderatorStyle: false,
        },
        message({ ...author, text: "Example moderator" }),
        {
          ...message({ ...author, text: "Example ordinary again" }),
          moderatorStyle: false,
        },
      ],
    });
    const { user } = setup(server);
    await enterTestLab(user);
    await waitFor(() =>
      expect(
        screen.getByRole("log", { name: "Testing room" }),
      ).toHaveTextContent("Example ordinary"),
    );
    for (const [text, variant] of [
      ["Example ordinary", "received"],
      ["Example moderator", "moderator"],
      ["Example ordinary again", "received"],
    ] as const) {
      expect(
        screen.getByText(text).closest("[data-message-variant]"),
      ).toHaveAttribute("data-message-variant", variant);
    }
    act(() => {
      server.latest.serverEmit("message:new", {
        ...message({
          roomSlug: "admin-lab",
          guestId: server.latest.guestId,
          nickname: "Ada Admin",
          role: "moderator",
          text: "My ordinary message",
        }),
        moderatorStyle: false,
      });
    });
    expect(
      screen.getByText("My ordinary message").closest("[data-message-variant]"),
    ).toHaveAttribute("data-message-variant", "sent");
    const search = screen.getByRole("combobox", { name: "Search messages" });
    await user.click(search);
    await user.type(search, "Example ordinary");
    const results = await screen.findByRole("listbox", {
      name: "Message results",
    });
    const result = within(results).getByRole("option", {
      name: /Example ordinary$/,
    });
    expect(result.closest("li")).toHaveAttribute(
      "data-message-variant",
      "received",
    );
  });

  it("organizes simulation tools in independent accordions", async () => {
    stubLogin("admin-token", "Ada Admin");
    const { user } = setup();
    await enterTestLab(user);
    await user.click(
      await screen.findByRole("button", { name: "Admin tools" }),
    );
    expect(
      screen.getByRole("button", { name: "Reset simulation" }),
    ).toBeVisible();
    expect(
      screen
        .getByRole("button", { name: "Reset simulation" })
        .closest("details"),
    ).toBeNull();
    expect(
      screen
        .getByRole("region", { name: "Admin tools" })
        .querySelector("details details"),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Quiet people" }).closest("details"),
    ).not.toHaveAttribute("open");
    expect(
      screen
        .getByRole("button", { name: "Quick scenarios" })
        .closest("details"),
    ).not.toHaveAttribute("open");
    await user.click(screen.getByRole("button", { name: "Quiet people" }));
    expect(screen.getByRole("button", { name: "Add a person" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Quick scenarios" }));
    expect(screen.getByRole("button", { name: "All scenarios" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Add a person" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Active people" }));
    expect(screen.getByRole("button", { name: "Add people" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Simulate a person" }));
    expect(
      screen.getByRole("button", { name: "Simulated action" }),
    ).toBeVisible();
  });

  it("confirms reset and reports a failure without clearing the scenario", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    server.acks["admin:lab:reset"] = () => ({
      ok: false,
      error: "unavailable",
    });
    const { user } = setup(server);
    await enterTestLab(user);
    await openTools(user);
    expect(screen.getByRole("button", { name: "All scenarios" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Add a person" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Reset simulation" }));
    expect(server.latest.emittedEvents("admin:lab:reset")).toHaveLength(0);
    await user.click(
      screen.getByRole("button", { name: "Clear Testing room" }),
    );
    await waitFor(() =>
      expect(server.latest.emittedEvents("admin:lab:reset")).toHaveLength(1),
    );
    expect(await screen.findAllByRole("alert")).not.toHaveLength(0);
    expect(
      screen.getByRole("button", { name: "Clear Testing room" }),
    ).toBeVisible();
  });

  it("shows and opens local unread room examples in the mixed scenario", async () => {
    saveSession({ nickname: "Ada Admin", token: "admin-token" });
    window.history.replaceState(null, "", "/rooms/admin-lab");
    const server = makeFakeServer();
    server.acks["admin:fake:scenario"] = (payload: { ids: string[] }) => {
      server.latest.serverEmit("room:presence", {
        roomSlug: "admin-lab",
        members: [
          {
            guestId: server.latest.guestId,
            nickname: "Ada Admin",
            role: "moderator",
          },
          ...payload.ids.map((guestId, index) => ({
            guestId,
            nickname: `Scenario ${index + 1}`,
            role: "member",
          })),
        ],
      });
      return { ok: true };
    };
    const { user } = setup(server);
    await screen.findByRole("button", { name: "Admin tools" });
    await openTools(user, ["Quick scenarios"]);
    await user.click(screen.getByRole("button", { name: "All scenarios" }));
    await screen.findByText("Scenario ready.");
    await user.click(screen.getByRole("button", { name: "Admin tools" }));

    const people = screen.getByRole(...sidebarElements.people());
    await waitFor(() => {
      expect(
        within(people).getByRole("button", { name: "Message Scenario 5" }),
      ).toHaveAccessibleDescription(/More than 5 unread messages/);
      expect(
        within(people).getByRole("button", { name: "Message Scenario 6" }),
      ).toHaveAccessibleDescription(/1 unread message/);
    });
    const exampleMany = screen.getByRole("button", {
      name: /Example room · Multiple unread.*6 here/,
    });
    const exampleOne = screen.getByRole("button", {
      name: /Example room · One unread.*1 here/,
    });
    const personMany = within(people).getByRole("button", {
      name: "Message Scenario 5",
    });
    expect(exampleMany).toHaveAccessibleDescription(
      "More than 5 unread messages",
    );
    expect(exampleMany).toHaveTextContent("5+");
    expect(exampleMany.querySelector(".row-time time")).toBeNull();
    expect(personMany.querySelector(".row-time time")).toBeInTheDocument();
    expect(exampleMany.querySelector(".row-badges > span")).toHaveClass(
      "bg-amber-400",
    );
    expect(exampleMany.querySelector(".row-badges > span")?.className).toBe(
      personMany.querySelector(".row-badges > span")?.className,
    );
    expect(exampleOne).toHaveAccessibleDescription("1 unread message");
    expect(exampleOne.querySelector(".row-badges")).toBeEmptyDOMElement();
    await user.click(exampleMany);
    const preview = screen.getByRole("region", {
      name: "Example room · Multiple unread",
    });
    expect(within(preview).getAllByRole("listitem")).toHaveLength(6);
    expect(
      screen.getByRole("button", {
        name: /Example room · Multiple unread.*6 here/,
      }),
    ).not.toHaveTextContent("5+");
    expect(exampleOne).toHaveAccessibleDescription("1 unread message");
    await user.click(exampleOne);
    expect(
      within(
        screen.getByRole("region", { name: "Example room · One unread" }),
      ).getAllByRole("listitem"),
    ).toHaveLength(1);
    expect(exampleOne).not.toHaveAccessibleDescription();
    await user.click(screen.getByRole("link", { name: "Open Testing room" }));
    expect(screen.getByRole("log", { name: "Testing room" })).toBeVisible();
    expect(
      screen.queryByRole("region", { name: "Example room · One unread" }),
    ).toBeNull();
  });

  it("creates the mixed scenario from the tools and shows its unread chats", async () => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(
      10000,
    );
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    let scenario!: {
      ids: string[];
      roomMessages: string[];
      ownRoomMessages: string[];
    };
    server.acks["admin:fake:scenario"] = (payload: typeof scenario) => {
      scenario = payload;
      server.latest.serverEmit("room:presence", {
        roomSlug: "admin-lab",
        members: [
          {
            guestId: server.latest.guestId,
            nickname: "Ada Admin",
            role: "moderator",
          },
          ...payload.ids.map((guestId, index) => ({
            guestId,
            nickname: `Scenario ${index + 1}`,
            role: "member",
          })),
        ],
      });
      payload.roomMessages.forEach((text, index) =>
        server.latest.serverEmit(
          "message:new",
          message({
            roomSlug: "admin-lab",
            guestId: payload.ids[index],
            nickname: `Scenario ${index + 1}`,
            role: "member",
            text,
          }),
        ),
      );
      payload.ownRoomMessages.forEach((text) =>
        server.latest.serverEmit("message:new", {
          ...message({
            roomSlug: "admin-lab",
            guestId: server.latest.guestId,
            nickname: "Ada Admin",
            role: "moderator",
            text,
          }),
          moderatorStyle: false,
        }),
      );
      return { ok: true };
    };
    server.acks["admin:lab:reset"] = () => {
      server.latest.serverEmit("room:history:cleared", {
        roomSlug: "admin-lab",
      });
      server.latest.serverEmit("room:presence", {
        roomSlug: "admin-lab",
        members: [
          {
            guestId: server.latest.guestId,
            nickname: "Ada Admin",
            role: "moderator",
          },
        ],
      });
      return { ok: true };
    };
    const { user } = setup(server);
    await enterTestLab(user);
    act(() =>
      server.latest.serverEmit("admin:rooms", {
        rooms: [
          { id: -1, name: "Test lab", slug: "admin-lab", maxMembers: 100 },
        ],
      }),
    );
    await openTools(user, ["Quick scenarios"]);
    await user.click(screen.getByRole("button", { name: "All scenarios" }));
    await screen.findByText("Scenario ready.");
    expect(server.latest.emittedEvents("admin:fake:scenario")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Admin tools" }));
    const list = screen.getByRole(...sidebarElements.people());
    expect(
      within(list).getByRole("heading", { name: "Requests from others" }),
    ).toBeVisible();
    expect(
      within(list).getByRole("heading", { name: "Requests you sent" }),
    ).toBeVisible();
    expect(
      within(list).getByRole("heading", { name: "Accepted chats" }),
    ).toBeVisible();
    await waitFor(() => {
      expect(
        within(list).getByRole("button", { name: "Message Scenario 5" }),
      ).toHaveAccessibleDescription(/More than 5 unread messages/);
      expect(
        within(list).getByRole("button", { name: "Message Scenario 6" }),
      ).toHaveAccessibleDescription(/1 unread message/);
    });
    expect(scenario.ids).toHaveLength(20);
    expect(scenario.roomMessages).toHaveLength(20);
    expect(scenario.ownRoomMessages).toHaveLength(2);
    const log = within(screen.getByRole("log", { name: "Testing room" }));
    const roomRow = (index: number) =>
      within(log.getByText(scenario.roomMessages[index]).closest("li")!);
    for (const text of scenario.ownRoomMessages) {
      expect(log.getByText(text).closest("li")).toHaveAttribute(
        "data-side",
        "right",
      );
    }
    expect(roomRow(15).queryByTitle("Favorite")).toBeNull();
    expect(roomRow(15).queryByText("Blocked")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Favorites" }));
    const favorites = screen.getByRole(...sidebarElements.people());
    for (const index of [9, 10, 11, 12]) {
      const person = within(favorites).queryByRole("button", {
        name: `Message Scenario ${index + 1}`,
      });
      if (index >= 11) {
        expect(person).toBeNull();
      } else {
        const sidebarRow = within(person!.closest("li")!);
        expect(await sidebarRow.findByTitle("Favorite")).toBeInTheDocument();
        expect(sidebarRow.queryByTitle("Blocked")).toBeNull();
      }
      if (index >= 11)
        expect(roomRow(index).queryByTitle("Favorite")).toBeNull();
      else
        expect(
          await roomRow(index).findByTitle("Favorite"),
        ).toBeInTheDocument();
      expect(roomRow(index).queryByText("Blocked") !== null).toBe(index >= 11);
    }
    await user.click(
      screen.getByRole("button", { name: "Blocked & reported" }),
    );
    const blocked = screen.getByRole(...sidebarElements.people());
    for (const index of [8, 11, 12, 13, 14, 18]) {
      const sidebarRow = within(
        within(blocked)
          .getByRole("button", { name: `Message Scenario ${index + 1}` })
          .closest("li")!,
      );
      expect(await sidebarRow.findByTitle("Blocked")).toBeInTheDocument();
      expect(await roomRow(index).findByText("Blocked")).toBeVisible();
    }
    await user.click(screen.getByRole("button", { name: "All" }));
    await openTools(user, ["Test controls"]);
    await user.click(screen.getByRole("button", { name: "Reset simulation" }));
    await user.click(
      screen.getByRole("button", { name: "Clear Testing room" }),
    );
    await waitFor(() => {
      expect(server.latest.emittedEvents("admin:lab:reset")).toEqual([
        { slug: "admin-lab" },
      ]);
      expect(screen.queryByText("Scenario ready.")).toBeNull();
      expect(within(list).queryByText("2 unread messages")).toBeNull();
    });
  });

  it("does not show the Test lab link to a moderator", async () => {
    stubLogin("signed-token", "Ada Mod");
    const { user } = setup();

    await signIn(user);
    await screen.findByRole("button", { name: "Account menu: Ada Mod" });

    expect(screen.getByRole(...lobby.join("General"))).toBeVisible();
    expect(
      screen.queryByRole("link", { name: "Join Testing room" }),
    ).toBeNull();
  });

  it("opens the Test lab from the admin header", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    const { user } = setup(server);

    await signIn(user);

    const link = await screen.findByRole("link", { name: "Join Testing room" });
    const header = screen.getByRole("banner");
    const tools = await within(header).findByRole("button", {
      name: "Admin tools",
    });
    const account = within(header).getByRole("button", {
      name: "Account menu: Ada Admin",
    });
    expect(link).toHaveAttribute("href", "/rooms/admin/testing-room");
    expect(link).not.toHaveAttribute("aria-current");
    expect(
      link.compareDocumentPosition(tools) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      tools.compareDocumentPosition(account) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Join Testing room" }),
    ).toBeNull();
    expect(screen.queryByRole("heading", { name: "Admin rooms" })).toBeNull();

    await user.click(link);

    await waitFor(() =>
      expect(server.latest.emittedEvents("room:join")).toContainEqual({
        slug: "admin-lab",
        includeActivity: true,
      }),
    );
    expect(
      await screen.findByRole("log", { name: "Testing room" }),
    ).toBeVisible();
    await waitFor(() =>
      expect(window.location.pathname).toBe("/rooms/admin/testing-room"),
    );
    expect(
      screen.getByRole("heading", { name: "Admin rooms", level: 2 }),
    ).toBeVisible();
    expect(
      screen.getByText("Testing room", { selector: ".room-header-title" }),
    ).toBeVisible();
    expect(link).toHaveTextContent("Testing room");
    await waitFor(() =>
      expect(
        screen.getByRole("link", { name: "Open Testing room" }),
      ).toHaveAttribute("aria-current", "page"),
    );
    await user.click(screen.getAllByRole("button", { name: "Rooms" })[0]);
    expect(
      await screen.findByRole("heading", { name: "Casual" }),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Open Testing room" }),
    ).not.toHaveAttribute("aria-current");
    await user.click(screen.getByRole("link", { name: "Open Testing room" }));
    expect(
      await screen.findByRole("log", { name: "Testing room" }),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Open Testing room" }),
    ).toHaveAttribute("aria-current", "page");
    expect(server.latest.emittedEvents("room:join")).toHaveLength(1);
  });

  it("opens the Test lab from another room", async () => {
    stubLogin("admin-token", "Ada Admin");
    const { user, server } = setup();

    await signIn(user);
    await user.click(await screen.findByRole(...lobby.join("General")));
    await screen.findByRole("log", { name: "General" });
    await user.click(screen.getByRole("link", { name: "Join Testing room" }));

    expect(
      await screen.findByRole("log", { name: "Testing room" }),
    ).toBeVisible();
    expect(server.latest.emittedEvents("room:join")).toEqual([
      { slug: "general", includeActivity: true },
      { slug: "admin-lab", includeActivity: true },
    ]);
  });
});

describe("a new tab", () => {
  it("waits for the restored session before revealing the complete lobby", async () => {
    const rooms = stubRooms();
    saveSession({ nickname: "Ada Admin", token: "admin-token" });
    const emit = FakeSocket.prototype.serverEmit;
    let restoreSession: (() => void) | undefined;
    const paused = vi
      .spyOn(FakeSocket.prototype, "serverEmit")
      .mockImplementation(function (this: FakeSocket, event, ...args) {
        if (event === "session") {
          restoreSession = () => emit.call(this, event, ...args);
        } else emit.call(this, event, ...args);
      });

    try {
      setup();
      await waitFor(() => {
        expect(rooms).toHaveBeenCalled();
        expect(restoreSession).toBeDefined();
      });
      expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
      expect(screen.getByRole(...lobby.rooms())).toBeVisible();
      expect(screen.queryByRole(...lobby.join("General"))).toBeNull();
      expect(
        screen.queryByRole("link", { name: "Join Testing room" }),
      ).toBeNull();

      await act(async () => restoreSession!());

      expect(
        await screen.findByRole("link", { name: "Join Testing room" }),
      ).toBeVisible();
      expect(screen.getByRole(...lobby.join("General"))).toBeVisible();
      expect(screen.queryByRole("status")).toBeNull();
    } finally {
      paused.mockRestore();
    }
  });

  it("is signed in as the admin who is signed in in the browser", async () => {
    stubLogin("admin-token", "Ada Admin");
    saveModerator({ nickname: "Ada Admin", token: "admin-token" });
    const server = makeFakeServer();

    setup(server);

    expect(
      await screen.findByRole("button", { name: "Admin tools" }),
    ).toBeInTheDocument();
    expect(server.createSocket.mock.calls[0]?.slice(0, 2)).toEqual([
      "Ada Admin",
      "admin-token",
    ]);
  });

  it("is signed in after signing in, and signs out for the browser too", async () => {
    stubLogin("admin-token", "Ada Admin");
    const { user } = setup();

    await signIn(user);
    await screen.findByRole("button", { name: "Account menu: Ada Admin" });

    expect(localStorage.getItem("chatter.moderator")).toContain("admin-token");

    await user.click(
      screen.getByRole("button", { name: "Account menu: Ada Admin" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Sign out" }));

    await waitFor(() =>
      expect(localStorage.getItem("chatter.moderator")).toBeNull(),
    );
  });
});

describe("reloading in a room", () => {
  afterEach(() => {
    window.history.replaceState(null, "", "/");
    sessionStorage.clear();
  });

  it.each(["/rooms/admin-lab", "/rooms/admin/testing-room"])(
    "restores the testing room from %s",
    async (path) => {
      stubLogin("admin-token", "Ada Admin");
      saveSession({ nickname: "Ada Admin", token: "admin-token" });
      window.history.replaceState(null, "", path);
      const server = makeFakeServer();

      setup(server);

      expect(
        await screen.findByRole("log", { name: "Testing room" }),
      ).toBeInTheDocument();
      expect(server.createSocket.mock.calls[0]?.slice(0, 2)).toEqual([
        "Ada Admin",
        "admin-token",
      ]);
      expect(server.latest.emittedEvents("room:join")).toEqual([
        { slug: "admin-lab", includeActivity: true },
      ]);
      await waitFor(() =>
        expect(window.location.pathname).toBe("/rooms/admin/testing-room"),
      );
    },
  );

  it("keeps whoever it was connected when the room is not theirs, and goes to the lobby", async () => {
    stubLogin("signed-token", "Ada Mod");
    saveSession({ nickname: "Ada Mod", token: "signed-token" });
    window.history.replaceState(null, "", "/rooms/admin-lab");
    const server = makeFakeServer();
    server.acks["room:join"] = () => ({ ok: false, error: "room_not_found" });

    setup(server);

    expect(
      await screen.findByRole("button", { name: "Account menu: Ada Mod" }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe("/");
  });
});

describe("the admin's tools", () => {
  it("keeps favorite, block, and person-report indicators synchronized between the sidebar and retained room messages", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer({ others: [] });
    server.acks["room:join"] = () => ({
      ok: true,
      history: [
        message({
          roomSlug: "admin-lab",
          guestId: "fake-offline-ida",
          nickname: "Ida",
          role: "member",
          text: "Hello from Ida",
        }),
      ],
    });
    const { user } = setup(server);
    await enterTestLab(user);
    const log = within(
      await screen.findByRole("log", { name: "Testing room" }),
    );
    const messageRow = () =>
      within(log.getByText("Hello from Ida").closest("li")!);
    const chooseMessageAction = async (name: string) =>
      user.click(
        (await openMessageMenu(user, "Hello from Ida")).getByRole("menuitem", {
          name,
        }),
      );
    await chooseMessageAction("View profile");
    const profile = await screen.findByRole("dialog", { name: "Ida" });
    expect(within(profile).getByText("Ida")).toBeInTheDocument();
    await waitFor(() =>
      expect(profile.contains(document.activeElement)).toBe(true),
    );
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await chooseMessageAction("Add favorite");
    expect(await messageRow().findByTitle("Favorite")).toBeInTheDocument();
    expect(
      (await openMessageMenu(user, "Hello from Ida")).getByRole("menuitem", {
        name: "Remove favorite",
      }),
    ).toBeEnabled();
    await user.keyboard("{Escape}");
    const sidebarRow = () =>
      within(screen.getByRole(...personElements.message("Ida")).closest("li")!);
    expect(await sidebarRow().findByTitle("Favorite")).toHaveClass(
      "text-favorite",
    );
    expect(messageRow().getByTitle("Favorite")).toHaveClass("text-amber-300");
    await chooseMessageAction("Block");
    expect(await messageRow().findByText("Blocked")).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Blocked & reported" }),
    );
    expect(await sidebarRow().findByTitle("Blocked")).toBeVisible();
    let menu = await openMessageMenu(user, "Hello from Ida");
    expect(menu.queryByRole("menuitem", { name: "Add favorite" })).toBeNull();
    expect(
      menu.queryByRole("menuitem", { name: "Remove favorite" }),
    ).toBeNull();
    await user.keyboard("{Escape}");
    await user.click(sidebarRow().getByRole(...personElements.actions("Ida")));
    await user.click(
      await screen.findByRole("menuitem", { name: "Report person" }),
    );
    const report = await screen.findByRole("dialog", {
      name: "Report about Ida",
    });
    await user.click(
      within(report).getByRole("button", { name: "Report and block" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(
      await messageRow().findByTitle("You reported this person"),
    ).toBeVisible();
    expect(
      await sidebarRow().findByTitle("Reported and blocked"),
    ).toBeVisible();
    expect(messageRow().queryByTitle("Favorite")).toBeNull();
    menu = await openMessageMenu(user, "Hello from Ida");
    expect(
      menu.queryByRole("menuitem", { name: "Remove favorite" }),
    ).toBeNull();
    expect(menu.queryByRole("menuitem", { name: "Unblock" })).toBeNull();
    await user.click(menu.getByRole("menuitem", { name: "View report" }));
    const messageDetails = await screen.findByRole("dialog", {
      name: "Report about Ida",
    });
    expect(messageDetails).toHaveTextContent("Something else");
    expect(
      within(messageDetails).getByRole("button", { name: "Withdraw report" }),
    ).toBeVisible();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(messageDetails).not.toBeInTheDocument());
    await user.click(sidebarRow().getByRole(...personElements.actions("Ida")));
    await user.click(screen.getByRole("menuitem", { name: "View report" }));
    const details = await screen.findByRole("dialog", {
      name: "Report about Ida",
    });
    await user.click(
      within(details).getByRole("button", { name: "Withdraw report" }),
    );
    await user.click(
      within(details).getByRole("button", { name: "Withdraw and unblock" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: "All" }));
    await waitFor(() => {
      expect(messageRow().queryByTitle("You reported this person")).toBeNull();
      expect(messageRow().queryByText("Blocked")).toBeNull();
      expect(screen.queryByRole(...personElements.message("Ida"))).toBeNull();
    });
    expect(messageRow().queryByTitle("Favorite")).toBeNull();
    await chooseMessageAction("Block");
    menu = await openMessageMenu(user, "Hello from Ida");
    expect(menu.queryByRole("menuitem", { name: "Add favorite" })).toBeNull();
    await user.click(menu.getByRole("menuitem", { name: "Unblock" }));
    expect(
      (await openMessageMenu(user, "Hello from Ida")).getByRole("menuitem", {
        name: "Add favorite",
      }),
    ).toBeEnabled();
    await user.click(screen.getByRole("menuitem", { name: "Report person" }));
    const messageReport = await screen.findByRole("dialog", {
      name: "Report about Ida",
    });
    await user.click(
      within(messageReport).getByRole("button", { name: "Report and block" }),
    );
    await waitFor(() => expect(messageReport).not.toBeInTheDocument());
    await user.click(
      screen.getByRole("button", { name: "Blocked & reported" }),
    );
    expect(await sidebarRow().findByTitle("Blocked")).toBeVisible();
    const reportBadge = await messageRow().findByRole("button", {
      name: "Reported",
    });
    await user.click(reportBadge);
    const reportedMessageDetails = await screen.findByRole("dialog", {
      name: "Report about Ida",
    });
    expect(reportedMessageDetails).toHaveTextContent("Hello from Ida");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(reportedMessageDetails).not.toBeInTheDocument());
    expect(messageRow().getByText("Blocked")).toBeVisible();
    expect(sidebarRow().getByTitle("Reported and blocked")).toBeVisible();
  });

  it.each([true, false])(
    "opens and blocks an offline simulated member from a message (simulation enabled: %s)",
    async (enabled) => {
      stubLogin("admin-token", "Ada Admin");
      const server = makeFakeServer({ others: [] });
      server.acks["room:join"] = () => ({
        ok: true,
        history: [
          message({
            roomSlug: "admin-lab",
            guestId: "fake-offline-ida",
            nickname: "Ida",
            role: "member",
            text: "Hello from Ida",
          }),
        ],
      });
      const { user } = setup(server);
      await enterTestLab(user);
      await screen.findByText("Hello from Ida");
      if (!enabled) {
        await openTools(user);
        await user.click(
          screen.getByRole("checkbox", { name: "Simulate member profiles" }),
        );
        await user.click(screen.getByRole("button", { name: "Admin tools" }));
      }
      await user.click(
        (await openMessageMenu(user, "Hello from Ida")).getByRole("menuitem", {
          name: "Block",
        }),
      );
      const menu = await openMessageMenu(user, "Hello from Ida");
      expect(menu.getByRole("menuitem", { name: "Unblock" })).toBeEnabled();
      expect(server.latest.emittedEvents("dm:block")).toHaveLength(0);
      await user.click(menu.getByRole("menuitem", { name: "Unblock" }));
      await user.click(
        (await openMessageMenu(user, "Hello from Ida")).getByRole("menuitem", {
          name: "Private chat",
        }),
      );
      expect(
        await screen.findByRole("textbox", { name: "Your first message" }),
      ).toBeInTheDocument();
      await waitFor(() =>
        expect(new URLSearchParams(window.location.search).get("chat")).toMatch(
          /^member:/,
        ),
      );
      act(() => window.history.back());
      await waitFor(() =>
        expect(
          screen.queryByRole("textbox", { name: "Your first message" }),
        ).toBeNull(),
      );
      expect(server.latest.emittedEvents("room:leave")).toHaveLength(0);
      act(() => window.history.forward());
      await screen.findByRole("textbox", { name: "Your first message" });
      expect(server.latest.emittedEvents("dm:unblock")).toHaveLength(0);
    },
  );

  it("can undo an earlier guest-DM block on a simulated member who has gone offline", async () => {
    stubLogin("admin-token", "Ada Admin");
    const ida = { guestId: "fake-ida", nickname: "Ida", role: "member" };
    const server = makeFakeServer({ others: [ida] });
    server.acks["room:join"] = () => ({
      ok: true,
      history: [
        message({
          roomSlug: "admin-lab",
          guestId: ida.guestId,
          nickname: ida.nickname,
          role: ida.role,
          text: "Hello from Ida",
        }),
      ],
    });
    const { user } = setup(server);
    await enterTestLab(user);
    await screen.findByText("Hello from Ida");
    await openTools(user);
    await user.click(
      screen.getByRole("checkbox", { name: "Simulate member profiles" }),
    );
    await user.click(screen.getByRole("button", { name: "Admin tools" }));
    await user.click(
      (await openMessageMenu(user, "Hello from Ida")).getByRole("menuitem", {
        name: "Block",
      }),
    );
    await waitFor(() =>
      expect(server.latest.emittedEvents("dm:block")).toEqual([
        { guestId: ida.guestId },
      ]),
    );
    act(() => {
      server.latest.serverEmit("room:presence", {
        roomSlug: "admin-lab",
        members: [
          {
            guestId: server.latest.guestId,
            nickname: "Ada Admin",
            role: "moderator",
          },
        ],
      });
      server.latest.serverEmit("dm:presence", {
        guestIds: [ida.guestId],
        members: [],
      });
    });
    await user.click(
      (await openMessageMenu(user, "Hello from Ida")).getByRole("menuitem", {
        name: "Unblock",
      }),
    );
    await waitFor(() =>
      expect(server.latest.emittedEvents("dm:unblock")).toEqual([
        { guestId: ida.guestId },
      ]),
    );
    await user.click(
      (await openMessageMenu(user, "Hello from Ida")).getByRole("menuitem", {
        name: "Private chat",
      }),
    );
    expect(
      await screen.findByRole("textbox", { name: "Your first message" }),
    ).toBeInTheDocument();
  });

  it("can open an offline simulated member captured only by a mention", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer({ others: [] });
    server.acks["room:join"] = () => ({
      ok: true,
      history: [
        {
          ...message({
            roomSlug: "admin-lab",
            guestId: "fake-author",
            nickname: "Other",
            text: "Hello @Mentioned Member",
          }),
          mentions: [
            {
              guestId: "fake-mentioned-member",
              nickname: "Mentioned Member",
              role: "member",
              avatar: "other",
            },
          ],
        },
      ],
    });
    const { user } = setup(server);
    await enterTestLab(user);
    await user.click(
      within(await screen.findByRole("log")).getByRole("button", {
        name: "Mentioned Member",
      }),
    );
    const profile = await screen.findByRole("dialog", {
      name: "Mentioned Member",
    });
    expect(
      await within(profile).findByRole("button", { name: "Private chat" }),
    ).toBeEnabled();
  });

  it("opens a simulated private chat from the sidebar and profile without losing drafts", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer({
      others: [
        {
          guestId: "fake-private",
          nickname: "Test Person",
          role: "member",
          avatar: "other",
        },
      ],
    });
    const { user } = setup(server);
    await enterTestLab(user);
    await openTools(user);
    await user.keyboard("{Escape}");
    const roomBox = await screen.findByRole("textbox", { name: "Message" });
    fillBox(roomBox, "Room draft");
    await user.click(screen.getByRole("button", { name: "Show room members" }));
    const people = within(
      screen.getByRole("complementary", { name: "People in this room" }),
    );
    await user.click(
      await people.findByRole("button", { name: "Message Test Person" }),
    );
    const introduction = await screen.findByRole("textbox", {
      name: "Your first message",
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(introduction.closest(".chat-slide-forward")).toBeNull();
    expect(screen.queryByText("0/500")).not.toBeInTheDocument();
    await user.type(introduction, "Private draft");
    await user.click(
      screen.getAllByRole("button", { name: "Actions for Test Person" })[0],
    );
    await user.click(screen.getByRole("menuitem", { name: "View profile" }));
    const profile = await screen.findByRole("dialog", {
      name: "Test Person",
    });
    await user.click(
      within(profile).getByRole("button", { name: "Back to private chat" }),
    );
    expect(
      await screen.findByRole("textbox", { name: "Your first message" }),
    ).toHaveDraft("Private draft");
    await user.click(screen.getByRole("button", { name: "Back to room" }));
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveTextContent(
      "Room draft",
    );
    expect(roomBox.closest(".chat-slide-back")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Show room members" }));
    await user.click(
      people.getByRole("button", { name: "Actions for Test Person" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "View profile" }));
    const reopenedProfile = await screen.findByRole("dialog", {
      name: "Test Person",
    });
    await user.click(
      within(reopenedProfile).getByRole("button", { name: "Private chat" }),
    );
    expect(
      await screen.findByRole("textbox", { name: "Your first message" }),
    ).toHaveDraft("Private draft");
    expect(server.latest.emittedEvents("dm:send")).toEqual([]);
  });

  it("opens the introduction from a member's room message but not their name", async () => {
    stubLogin("admin-token", "Ada Admin");
    const fake = {
      guestId: "fake-inline-member",
      nickname: "Test Person",
      role: "member",
      avatar: "other",
    };
    const server = makeFakeServer({ others: [fake] });
    const { user } = setup(server);
    await enterTestLab(user);
    await openTools(user);
    await user.keyboard("{Escape}");
    act(() =>
      server.latest.serverEmit("message:new", {
        ...fake,
        id: "member-room-message",
        roomSlug: "admin-lab",
        text: "Hello from Test Person",
        sentAt: new Date().toISOString(),
      }),
    );
    const log = within(screen.getByRole("log", { name: "Testing room" }));
    await user.click(log.getByText("Test Person"));
    expect(
      screen.queryByRole("textbox", { name: "Your first message" }),
    ).toBeNull();
    await user.click(log.getByText("Hello from Test Person"));
    expect(
      await screen.findByRole("textbox", { name: "Your first message" }),
    ).toHaveAttribute("contenteditable", "true");
    expect(server.latest.emittedEvents("dm:send")).toEqual([]);
    expect(server.latest.emittedEvents("message:send")).toEqual([]);
    expect(server.latest.emittedEvents("chat:typing")).not.toContainEqual(
      expect.objectContaining({ toGuestId: fake.guestId }),
    );
    expect(
      vi
        .mocked(fetch)
        .mock.calls.some(([url]) => String(url).endsWith("/members")),
    ).toBe(false);
  });

  it("selects member crowd accounts and opens profiles without follow features", async () => {
    stubLogin("admin-token", "Ada Admin");
    const fake = {
      guestId: "fake-crowd-profile",
      nickname: "Crowd Person",
      role: "guest",
      avatar: "other",
    };
    const server = makeFakeServer({ others: [fake] });
    const { user } = setup(server);
    await enterTestLab(user);
    await openTools(user);
    await user.click(
      screen.getByRole("button", { name: "Account type for Add people" }),
    );
    await user.click(screen.getByRole("option", { name: "Members" }));
    expect(server.latest.emittedEvents("admin:crowd:role")).toEqual([]);
    const amount = screen.getByRole("textbox", { name: "People to add" });
    await user.clear(amount);
    await user.type(amount, "1");
    await user.click(screen.getByRole("button", { name: "Add people" }));
    expect(server.latest.emittedEvents("admin:crowd:add")).toEqual([
      { people: 1, role: "member", slug: "admin-lab" },
    ]);
    await act(async () => {
      server.latest.serverEmit("crowd:state", {
        roomSlug: "admin-lab",
        status: "running",
        people: 1,
        target: 1,
        role: "member",
      });
      server.latest.serverEmit("room:presence", {
        roomSlug: "admin-lab",
        members: [{ ...fake, role: "member" }],
      });
    });
    await waitFor(() =>
      expect(
        screen.getByRole("checkbox", { name: "Simulate member profiles" }),
      ).toBeChecked(),
    );
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Show room members" }));
    await user.click(
      await screen.findByRole("button", { name: "Actions for Crowd Person" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "View profile" }));
    const profile = await screen.findByRole("dialog", {
      name: "Crowd Person",
    });
    await within(profile).findByRole("button", {
      name: "Actions for Crowd Person",
    });
    expect(within(profile).queryByRole("button", { name: "Block" })).toBeNull();
    expect(
      within(profile).queryByRole("button", { name: /^(follow|unfollow)$/i }),
    ).toBeNull();
    expect(
      within(profile).queryByRole("button", { name: "Test controls" }),
    ).toBeNull();
    expect(within(profile).queryByRole("button", { name: "Inbox" })).toBeNull();
    await user.click(within(profile).getByRole("button", { name: "Close" }));
    await openTools(user);
    await user.click(screen.getByRole("button", { name: "Simulated action" }));
    expect(screen.queryByRole("option", { name: /follow/i })).toBeNull();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "My member profile" }));
    const own = await screen.findByRole("dialog", {
      name: "Ada Admin",
    });
    await within(own).findByRole("heading", { name: "Ada Admin" });
    expect(within(own).queryByText(/following|followers/i)).toBeNull();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(within(own).queryByRole("tab")).toBeNull();
    expect(
      within(own).queryByRole("button", { name: "Edit member profile" }),
    ).toBeNull();
    expect(
      within(own).queryByRole("button", { name: "Test controls" }),
    ).toBeNull();
    expect(
      within(own).queryByText(/Member details.*inbox are simulated/),
    ).toBeNull();
    expect(within(own).queryByRole("button", { name: "Inbox" })).toBeNull();
    expect(
      within(own).getByRole("button", { name: "Edit profile" }),
    ).toBeVisible();
    await user.click(within(own).getByRole("button", { name: "Edit profile" }));
    expect(
      await within(own).findByRole("textbox", { name: "About" }),
    ).toBeVisible();
    expect(memberDataRequests()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: "profile", target: "self" }),
        expect.objectContaining({ action: "gallery", target: "self" }),
      ]),
    );
    expect(
      memberDataRequests().every((command) => command.target === "self"),
    ).toBe(true);
    await user.click(within(own).getByRole("button", { name: "Cancel" }));
    await user.click(within(own).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await openTools(user);
    await user.click(screen.getByRole("button", { name: "Reset simulation" }));
    await user.click(
      screen.getByRole("button", { name: "Clear Testing room" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("region", { name: "Admin tools" })).toBeVisible();
  });

  it.each([false, true])(
    "runs Testing room scenarios from outside it (in public room: %s)",
    async (inPublicRoom) => {
      stubLogin("admin-token", "Ada Admin");
      const server = makeFakeServer();
      server.acks["admin:fake:scenario"] = (payload: {
        slug: string;
        ids: string[];
      }) => {
        server.latest.serverEmit("admin:people", {
          roomSlug: payload.slug,
          members: payload.ids.map((guestId, index) => ({
            guestId,
            nickname: `Remote person ${index + 1}`,
            role: "member",
          })),
        });
        return { ok: true };
      };
      const { user } = setup(server);
      if (inPublicRoom) await signInAndJoin(user);
      else await signIn(user);
      await openTools(user);
      expect(
        screen.getByRole("checkbox", { name: "Simulate member profiles" }),
      ).toBeVisible();
      await user.click(
        screen.getByRole("button", { name: "Incoming requests" }),
      );
      await waitFor(() =>
        expect(
          screen.getByRole("region", { name: "Admin tools" }),
        ).toHaveTextContent("Scenario ready."),
      );
      expect(server.latest.emittedEvents("admin:fake:scenario")).toEqual([
        expect.objectContaining({ slug: "admin-lab", ids: expect.any(Array) }),
      ]);
      const personRow = await screen.findByRole("button", {
        name: "Message Remote person 1",
      });
      await waitFor(() =>
        expect(personRow.querySelector(".row-bottom")).toHaveTextContent(
          "I noticed we share an interest in hiking.",
        ),
      );
      expect(personRow.querySelector(".row-time time")).toBeInTheDocument();
      const direct = screen.getByRole("spinbutton", { name: "Typing to you" });
      const room = screen.getByRole("spinbutton", {
        name: "Typing to the room",
      });
      fireEvent.change(direct, { target: { value: "1" } });
      fireEvent.change(room, { target: { value: "1" } });
      await user.click(screen.getByRole("button", { name: "Simulate typing" }));
      expect(server.latest.emittedEvents("admin:crowd:typing")).toEqual([
        { slug: "admin-lab", room: 1, direct: 1 },
      ]);
      expect(window.location.pathname).toBe(
        inPublicRoom ? "/rooms/general" : "/",
      );
      expect(server.latest.emittedEvents("message:send")).toEqual([]);
      expect(screen.queryByRole("button", { name: "Inbox" })).toBeNull();
      expect(
        screen
          .getByRole("banner", { name: "Winkly" })
          .querySelector('button[aria-label="Inbox"]'),
      ).toBeNull();
    },
  );

  it("keeps simulated favorites and remote Testing room controls across rooms", async () => {
    stubLogin("admin-token", "Ada Admin");
    const fake = {
      guestId: "fake-favorite-member",
      nickname: "Favorite Member",
      role: "member",
      avatar: "other",
    };
    const server = makeFakeServer({ others: [fake] });
    const { user } = setup(server);
    await enterTestLab(user);
    await openTools(user);
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Show room members" }));
    await user.click(
      await screen.findByRole("button", {
        name: "Actions for Favorite Member",
      }),
    );
    await user.click(screen.getByRole("menuitem", { name: "View profile" }));
    const profile = await screen.findByRole("dialog", {
      name: "Favorite Member",
    });
    await user.click(
      await within(profile).findByRole("button", {
        name: "Actions for Favorite Member",
      }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Add favorite" }));
    await user.click(within(profile).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await openTools(user);
    await user.click(
      screen.getByRole("checkbox", { name: "Simulate member profiles" }),
    );
    await user.keyboard("{Escape}");
    await user.click(screen.getAllByRole("button", { name: "Rooms" })[0]);
    await user.click(await screen.findByRole(...lobby.join("General")));
    await screen.findByRole("log", { name: "General" });
    await user.click(
      screen.getByRole("button", { name: "Account menu: Ada Admin" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Your profile" }));
    const own = await screen.findByRole("dialog", { name: "Ada Admin" });
    expect(
      within(own).getByRole("button", { name: "Edit profile" }),
    ).toBeVisible();
    expect(within(own).queryByRole("tab", { name: "Settings" })).toBeNull();
    await user.click(within(own).getByRole("button", { name: "Close" }));
    await user.click(screen.getByRole("button", { name: "Favorites" }));
    const favorites = screen.getByRole(...sidebarElements.people());
    expect(
      await within(favorites).findByText("Simulation: Favorites"),
    ).toBeVisible();
    await user.click(
      await within(favorites).findByRole("button", {
        name: "Message Favorite Member",
      }),
    );
    expect(
      await screen.findByRole("log", {
        name: "Private chat with Favorite Member",
      }),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Back to room" }));
    expect(screen.getByRole("log", { name: "General" })).toBeVisible();
    expect(
      screen
        .getByRole("banner", { name: "Winkly" })
        .querySelector('button[aria-label="Inbox"]'),
    ).toBeNull();
    await openTools(user);
    expect(
      screen.getByRole("checkbox", { name: "Simulate member profiles" }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Inbox" })).toBeNull();
    expect(memberDataRequests()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: "profile", target: "self" }),
        expect.objectContaining({ action: "gallery", target: "self" }),
      ]),
    );
    expect(
      memberDataRequests().every((command) => command.target === "self"),
    ).toBe(true);
    await user.keyboard("{Escape}");
    await user.click(screen.getAllByRole("button", { name: "Rooms" })[0]);
    await user.click(
      await screen.findByRole("link", { name: "Join Testing room" }),
    );
    await screen.findByRole("log", { name: "Testing room" });
    await user.click(screen.getByRole("button", { name: "Favorites" }));
    const labFavorites = within(
      screen.getByRole("complementary", { name: "Chats" }),
    ).getByRole(...sidebarElements.people());
    expect(
      await within(labFavorites).findByRole("button", {
        name: "Message Favorite Member",
      }),
    ).toBeVisible();
  });

  it.each([
    ["Message", "message"],
    ["Success", "success"],
    ["Info", "info"],
    ["Warning", "warning"],
    ["Error", "error"],
    ["Loading", "loading"],
  ] as const)(
    "previews a %s notification without sending a server command",
    async (label, method) => {
      const preview = vi.spyOn(toast, method).mockReturnValue("preview");
      try {
        stubLogin("admin-token", "Ada Admin");
        const { user, server } = setup();
        await signIn(user);
        await openTools(user);
        await user.click(screen.getByRole("button", { name: label }));
        expect(preview).toHaveBeenCalledWith(
          expect.any(String),
          expect.objectContaining({
            id: `admin-toast-preview-${method === "message" ? "default" : method}`,
          }),
        );
        expect(
          screen.getByRole("region", { name: "Admin tools" }),
        ).toBeVisible();
        expect(server.latest.emittedEvents("admin:crowd:add")).toHaveLength(0);
      } finally {
        preview.mockRestore();
      }
    },
  );

  it("opens by keyboard with independent collapsible tool sections", async () => {
    stubLogin("admin-token", "Ada Admin");
    const { user } = setup();
    await signIn(user);
    const toggle = await screen.findByRole("button", { name: "Admin tools" });
    toggle.focus();
    await user.keyboard("{Enter}");
    const panel = await screen.findByRole("region", { name: "Admin tools" });
    expect(
      within(panel).getByRole("button", { name: "Move Admin tools" }),
    ).toHaveFocus();
    expect(
      within(panel).getByRole("button", { name: "Save simulated queue" }),
    ).not.toBeVisible();
    await user.click(
      within(panel).getByRole("button", { name: "Room capacity" }),
    );
    await user.click(within(panel).getByRole("button", { name: "Previews" }));
    expect(
      within(panel).getByRole("button", { name: "Save simulated queue" }),
    ).toBeVisible();
    expect(
      within(panel).getByRole("button", { name: "Success" }),
    ).toBeVisible();
    await user.click(
      within(panel).getByRole("button", { name: "Room capacity" }),
    );
    expect(
      within(panel).getByRole("button", { name: "Save simulated queue" }),
    ).not.toBeVisible();
    expect(
      within(panel).getByRole("button", { name: "Success" }),
    ).toBeVisible();
    await user.click(within(panel).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("region", { name: "Admin tools" })).toBeNull();
    expect(toggle).toHaveFocus();
  });

  it("keeps tools open across actions and outside clicks until the header toggle is clicked", async () => {
    stubLogin("admin-token", "Ada Admin");
    const { user, server } = setup();
    await signIn(user);
    await openTools(user);

    for (const name of [
      "Add a person",
      "Add a person",
      "Fill the room",
      "Remove a person",
      "Remove everybody",
    ]) {
      await user.click(screen.getByRole("button", { name }));
      expect(screen.getByRole("region", { name: "Admin tools" })).toBeVisible();
    }
    expect(server.latest.emittedEvents("admin:fake:add")).toEqual([
      { slug: "admin-lab", role: "guest" },
      { slug: "admin-lab", role: "guest" },
    ]);
    expect(server.latest.emittedEvents("admin:fake:fill")).toHaveLength(1);
    expect(server.latest.emittedEvents("admin:fake:remove")).toHaveLength(1);
    expect(server.latest.emittedEvents("admin:fake:clear")).toHaveLength(1);

    await user.click(screen.getByRole(...lobby.rooms()));
    expect(screen.getByRole("region", { name: "Admin tools" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Admin tools" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("region", { name: "Admin tools" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("keeps the chats sidebar open when interacting with admin tools and the room composer", async () => {
    stubLogin("admin-token", "Ada Admin");
    const { user } = setup();
    await enterTestLab(user);
    await openTools(user);
    await user.click(screen.getAllByRole("button", { name: "Rooms" })[0]);
    const sidebar = screen.getByRole("complementary", { name: "Chats" });
    expect(sidebar).toBeVisible();

    await user.click(
      screen.getByRole("button", { name: "Account type for Add a person" }),
    );
    const options = screen.getByRole("listbox");
    expect(options.closest("[data-admin-tools-portal]")).not.toBeNull();
    await user.click(within(options).getByRole("option", { name: "Members" }));
    expect(sidebar).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Add a person" }));
    expect(sidebar).toBeVisible();
    const handle = screen.getByRole("button", { name: "Move Admin tools" });
    handle.focus();
    await user.keyboard("{ArrowLeft}{Escape}");
    expect(sidebar).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Admin tools" }));
    expect(sidebar).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Admin tools" }));
    expect(sidebar).toBeVisible();
    await user.click(screen.getByRole("link", { name: "Open Testing room" }));
    await user.click(screen.getByRole("textbox", { name: /^Message$/ }));
    expect(sidebar).toBeVisible();
    expect(sidebar).not.toHaveAttribute("inert");
  });

  it("uses an independent account type beside each simulated-person action", async () => {
    stubLogin("admin-token", "Ada Admin");
    const { user, server } = setup();
    await enterTestLab(user);
    await openTools(user);
    const person = screen.getByRole("button", {
      name: "Account type for Add a person",
    });
    const fill = screen.getByRole("button", {
      name: "Account type for Fill the room",
    });
    const crowd = screen.getByRole("button", {
      name: "Account type for Add people",
    });
    expect(
      screen.getByRole("button", { name: "Add a person" }).parentElement,
    ).toContainElement(person);
    expect(
      screen.getByRole("button", { name: "Fill the room" }).parentElement,
    ).toContainElement(fill);
    expect(
      screen.getByRole("textbox", { name: "People to add" }).closest("form"),
    ).toContainElement(crowd);
    expect(screen.queryByRole("button", { name: "Add a member" })).toBeNull();

    await user.click(person);
    await user.click(screen.getByRole("option", { name: "Members" }));
    await user.click(crowd);
    await user.click(screen.getByRole("option", { name: "Members" }));
    expect(fill).toHaveTextContent("Guests");
    await user.click(screen.getByRole("button", { name: "Add a person" }));
    await user.click(screen.getByRole("button", { name: "Fill the room" }));
    const amount = screen.getByRole("textbox", { name: "People to add" });
    await user.clear(amount);
    await user.type(amount, "1{Enter}");
    expect(server.latest.emittedEvents("admin:fake:add")).toEqual([
      { slug: "admin-lab", role: "member" },
    ]);
    expect(server.latest.emittedEvents("admin:fake:fill")).toEqual([
      { slug: "admin-lab", role: "guest" },
    ]);
    expect(server.latest.emittedEvents("admin:crowd:add")).toEqual([
      { slug: "admin-lab", people: 1, role: "member" },
    ]);

    await user.click(fill);
    await user.click(screen.getByRole("option", { name: "Members" }));
    await user.click(person);
    await user.click(screen.getByRole("option", { name: "Guests" }));
    expect(crowd).toHaveTextContent("Members");
    await user.click(screen.getByRole("button", { name: "Add a person" }));
    await user.click(screen.getByRole("button", { name: "Fill the room" }));
    expect(server.latest.emittedEvents("admin:fake:add").at(-1)).toEqual({
      slug: "admin-lab",
      role: "guest",
    });
    expect(server.latest.emittedEvents("admin:fake:fill").at(-1)).toEqual({
      slug: "admin-lab",
      role: "member",
    });
  });

  it("keeps a dialog open and the admin tools usable when interacting with them", async () => {
    stubLogin("admin-token", "Ada Admin");
    const { user } = setup();
    await enterTestLab(user);
    await openTools(user);
    await user.click(
      screen.getByRole("button", { name: "Account menu: Ada Admin" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Settings" }));
    const dialog = await screen.findByRole("dialog", { name: "Settings" });
    const tools = screen.getByRole("region", { name: "Admin tools" });
    await user.click(
      within(tools).getByRole("button", {
        name: "Account type for Add a person",
      }),
    );
    await user.click(screen.getByRole("option", { name: "Members" }));
    expect(dialog).toBeVisible();
    await user.click(
      within(tools).getByRole("button", { name: "Add a person" }),
    );
    await user.keyboard("{Escape}");
    expect(dialog).toBeVisible();
    expect(tools).toBeVisible();
    await user.click(within(tools).getByRole("button", { name: /^Close$/ }));
    expect(dialog).toBeVisible();
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("uses normal keyboard buttons and stays open on Escape", async () => {
    stubLogin("admin-token", "Ada Admin");
    const { user, server } = setup();
    await signIn(user);
    await openTools(user);
    screen.getByRole("button", { name: "Add a person" }).focus();
    await user.keyboard("{Enter} ");
    expect(server.latest.emittedEvents("admin:fake:add")).toHaveLength(2);
    expect(screen.getByRole("region", { name: "Admin tools" })).toBeVisible();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("region", { name: "Admin tools" })).toBeVisible();
    screen.getByRole("button", { name: "Admin tools" }).focus();
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("region", { name: "Admin tools" })).toBeNull();
  });

  it("configures admin queue mode and validates simulated people ahead", async () => {
    stubLogin("admin-token", "Ada Admin");
    const { user, server } = setup();
    await signIn(user);
    await openTools(user);
    const toggle = screen.getByRole("checkbox", {
      name: "Queue when rooms are full",
    });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);
    await waitFor(() => expect(toggle).toBeChecked());
    const input = screen.getByRole("spinbutton", {
      name: "Simulated people ahead (0–1000)",
    });
    const save = screen.getByRole("button", { name: "Save simulated queue" });
    await user.clear(input);
    await user.type(input, "1001");
    await user.click(save);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(server.latest.emittedEvents("admin:queue:settings")).toEqual([
      { slug: "admin-lab", enabled: true, ahead: 0 },
    ]);
    await user.clear(input);
    await user.type(input, "20");
    await user.click(save);
    expect(input).toHaveFocus();
    expect(server.latest.emittedEvents("admin:queue:settings")).toEqual([
      { slug: "admin-lab", enabled: true, ahead: 0 },
      { slug: "admin-lab", enabled: true, ahead: 20 },
    ]);
  });

  it("offers queue advancement to an admin waiting for the Test lab", async () => {
    stubLogin("admin-token", "Ada Admin");
    const { user, server } = setup();
    await signIn(user);
    await openTools(user);
    await user.click(
      screen.getByRole("checkbox", { name: "Queue when rooms are full" }),
    );
    await user.keyboard("{Escape}");
    server.latest.acks["room:join"] = () => ({ ok: false, error: "room_full" });
    server.latest.acks["room:queue:join"] = () => ({
      ok: true,
      queued: true,
      position: 21,
    });
    await user.click(
      await screen.findByRole("link", { name: "Join Testing room" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Queue for Testing room",
    });
    expect(within(dialog).getByRole("status")).toHaveTextContent("Position 21");
    expect(
      within(dialog).queryByRole("button", { name: "Leave queue" }),
    ).not.toBeInTheDocument();
    await openTools(user);
    await user.click(screen.getByRole("button", { name: "Advance queue" }));
    expect(server.latest.emittedEvents("admin:queue:advance")).toEqual([
      { slug: "admin-lab" },
    ]);
    act(() =>
      server.latest.serverEmit("room:queue", {
        roomSlug: "admin-lab",
        position: 20,
      }),
    );
    expect(within(dialog).getByRole("status")).toHaveTextContent("Position 20");
    expect(screen.getByRole("region", { name: "Admin tools" })).toBeVisible();
  });

  it("are not there for a moderator", async () => {
    stubLogin("signed-token", "Ada Mod");
    const { user } = setup();

    await signInAndJoin(user);
    await screen.findByRole("button", { name: "Account menu: Ada Mod" });

    expect(screen.queryByRole("button", { name: "Admin tools" })).toBeNull();
  });

  it("work on the Test lab from the list of rooms and from another room", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    const { user } = setup(server);

    await signIn(user);
    await openTools(user);
    await user.click(
      await screen.findByRole("button", { name: "Add a person" }),
    );

    expect(server.latest.emittedEvents("admin:fake:add")).toEqual([
      { slug: "admin-lab", role: "guest" },
    ]);
    expect(server.latest.emittedEvents("room:join")).toEqual([]);

    await user.click(await screen.findByRole(...lobby.join("General")));
    expect(
      await screen.findByRole("region", { name: "Admin tools" }),
    ).toBeVisible();
    await openTools(user);
    await user.click(
      await screen.findByRole("button", { name: "Fill the room" }),
    );

    expect(server.latest.emittedEvents("admin:fake:fill")).toEqual([
      { slug: "admin-lab", role: "guest" },
    ]);
  });

  it("fill a test room", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    const { user } = setup(server);

    await enterTestLab(user);
    await openTools(user);
    await user.click(
      await screen.findByRole("button", { name: "Fill the room" }),
    );

    expect(server.latest.emittedEvents("admin:fake:fill")).toHaveLength(1);
  });

  it.each([
    ["Inactive", "inactivity", "You were disconnected for being inactive."],
    ["Banned", "banned", "You are banned from this chat."],
    ["Replaced", "replaced", "You opened the chat in another window"],
    ["Expired", "invalid_token", "Your session has expired."],
  ])(
    "leaves only the room with a persistent explanation for %s",
    async (label, reason, explanation) => {
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches: query === "(prefers-reduced-motion: reduce)",
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));
      stubLogin("admin-token", "Ada Admin");
      const server = makeFakeServer();
      const { user } = setup(server, [0]);

      await signInAndJoin(user);
      await screen.findByRole("log", { name: "General" });
      await openTools(user);
      await user.click(await screen.findByRole("button", { name: label }));

      expect(server.latest.emittedEvents("admin:kick")).toEqual([{ reason }]);
      act(() => {
        server.latest.serverEmit("kicked", { reason, roomOnly: true });
      });
      expect(await screen.findByRole("alert")).toHaveTextContent(explanation);
      expect(await screen.findByRole(...lobby.rooms())).toBeVisible();
      expect(screen.queryByRole("log")).not.toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent(explanation);
      expect(
        screen.getByRole("alert").closest(".rooms-overview-content"),
      ).not.toBeNull();
      expect(
        screen.getByRole("button", { name: "Account menu: Ada Admin" }),
      ).toBeVisible();
      expect(server.latest.disconnected).toBe(false);
      expect(server.createSocket).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole(...lobby.join("General")));
      expect(await screen.findByRole("log", { name: "General" })).toBeVisible();
    },
  );
});

describe("the crowd", () => {
  it("changes the room limit and updates crowd bounds and participant totals live", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    const { user } = setup(server);
    await enterTestLab(user);
    act(() =>
      server.latest.serverEmit("room:presence", {
        roomSlug: "admin-lab",
        members: [
          { guestId: "mod-1", nickname: "Ada Admin", role: "moderator" },
          { guestId: "mod-2", nickname: "Grace", role: "moderator" },
          { guestId: "guest-bob", nickname: "Bob", role: "guest" },
          { guestId: "member-carol", nickname: "Carol", role: "member" },
        ],
      }),
    );
    await user.click(screen.getByRole("button", { name: "Show room members" }));
    await user.click(screen.getByRole("button", { name: "Filters" }));
    expect(screen.getByText("In this room (2 of 10)")).toBeVisible();
    await user.keyboard("{Escape}");
    await openTools(user);
    const limit = screen.getByRole("spinbutton", { name: "Room limit" });
    expect(limit).toHaveValue(10);
    for (const invalid of ["0", "1001", "1.5"]) {
      await user.clear(limit);
      await user.type(limit, invalid);
      await user.click(screen.getByRole("button", { name: "Save room limit" }));
      expect(limit).toHaveAttribute("aria-invalid", "true");
      expect(server.latest.emittedEvents("admin:room:limit")).toEqual([]);
    }
    await user.clear(limit);
    await user.type(limit, "100{Enter}");
    expect(server.latest.emittedEvents("admin:room:limit")).toEqual([
      { slug: "admin-lab", maxMembers: 100 },
    ]);
    act(() =>
      server.latest.serverEmit("admin:rooms", {
        rooms: [
          { id: -1, name: "Test lab", slug: "admin-lab", maxMembers: 100 },
        ],
      }),
    );
    await user.click(screen.getByRole("button", { name: "Filters" }));
    expect(screen.getByText("In this room (2 of 100)")).toBeVisible();
    await user.keyboard("{Escape}");
    expect(
      screen.getByRole("textbox", { name: "People to add" }),
    ).toBeVisible();
    expect(screen.getByRole("spinbutton", { name: "Room limit" })).toHaveValue(
      100,
    );
  });

  const told = (
    server: ReturnType<typeof makeFakeServer>,
    status: string,
    people: number,
    target: number,
  ) =>
    act(() =>
      server.latest.serverEmit("crowd:state", {
        roomSlug: "admin-lab",
        status,
        people,
        target,
      }),
    );

  it("previews separate private and room typing counts and can restart them without closing the menu", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    const { user } = setup(server);
    await enterTestLab(user);
    await openTools(user);
    const start = screen.getByRole("button", { name: "Simulate typing" });
    expect(
      screen.queryByRole("button", { name: "Stop simulated typing" }),
    ).not.toBeInTheDocument();
    const direct = screen.getByRole("spinbutton", { name: "Typing to you" });
    const room = screen.getByRole("spinbutton", { name: "Typing to the room" });
    expect(start).toBeDisabled();
    expect(direct).toBeDisabled();
    expect(room).toBeDisabled();
    expect(direct).not.toBeInvalid();
    expect(room).not.toBeInvalid();
    await user.click(start);
    expect(server.latest.emittedEvents("admin:crowd:typing")).toEqual([]);
    told(server, "running", 1, 19);
    expect(start).toBeDisabled();
    expect(start).toHaveAttribute(
      "title",
      "Needs 4 simulated people (1 available)",
    );
    expect(direct).not.toBeInvalid();
    expect(room).not.toBeInvalid();
    told(server, "paused", 19, 19);
    told(server, "paused", 3, 19);
    expect(start).toBeDisabled();
    expect(start).toHaveAttribute(
      "title",
      "Needs 4 simulated people (3 available)",
    );
    told(server, "paused", 19, 19);
    expect(start).toBeEnabled();
    expect(direct).toBeEnabled();
    expect(room).toBeEnabled();
    await user.clear(direct);
    await user.type(direct, "7");
    await user.clear(room);
    await user.type(room, "12{Enter}");
    expect(server.latest.emittedEvents("admin:crowd:typing")).toEqual([
      { room: 12, direct: 7, slug: "admin-lab" },
    ]);
    expect(screen.getByRole("region", { name: "Admin tools" })).toBeVisible();
    await user.keyboard("{Escape}");
    await openTools(user);
    expect(
      screen.getByRole("spinbutton", { name: "Typing to you" }),
    ).toHaveValue(7);
    expect(
      screen.getByRole("spinbutton", { name: "Typing to the room" }),
    ).toHaveValue(12);
    await user.click(screen.getByRole("button", { name: "Simulate typing" }));
    expect(server.latest.emittedEvents("admin:crowd:typing").at(-1)).toEqual({
      room: 12,
      direct: 7,
      slug: "admin-lab",
    });
    expect(screen.getByRole("region", { name: "Admin tools" })).toBeVisible();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("region", { name: "Admin tools" })).toBeVisible();
    await openTools(user);
    told(server, "paused", 5, 5);
    const reopenedRoom = screen.getByRole("spinbutton", {
      name: "Typing to the room",
    });
    await user.click(screen.getByRole("button", { name: "Simulate typing" }));
    expect(reopenedRoom).toHaveAttribute("aria-invalid", "true");
    expect(server.latest.emittedEvents("admin:crowd:typing")).toHaveLength(2);
    await user.clear(reopenedRoom);
    await user.type(reopenedRoom, "-1");
    await user.click(screen.getByRole("button", { name: "Simulate typing" }));
    expect(reopenedRoom).toHaveAttribute("aria-invalid", "true");
    expect(server.latest.emittedEvents("admin:crowd:typing")).toHaveLength(2);
  });

  it("previews typing with people added using Fill room without starting a crowd", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    const { user } = setup(server);
    await enterTestLab(user);
    await openTools(user);
    await user.click(screen.getByRole("button", { name: "Fill the room" }));
    act(() =>
      server.latest.serverEmit("room:presence", {
        roomSlug: "admin-lab",
        members: Array.from({ length: 6 }, (_, index) => ({
          guestId: `fake-${index}`,
          nickname: `Person ${index}`,
          role: "guest",
        })),
      }),
    );
    const start = screen.getByRole("button", { name: "Simulate typing" });
    expect(start).toBeEnabled();
    await user.click(start);
    expect(server.latest.emittedEvents("admin:crowd:typing")).toEqual([
      { room: 3, direct: 1, slug: "admin-lab" },
    ]);
  });

  it("starts with the number typed, 20 until another is", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    const { user } = setup(server);

    await enterTestLab(user);
    act(() =>
      server.latest.serverEmit("admin:rooms", {
        rooms: [
          { id: -1, name: "Test lab", slug: "admin-lab", maxMembers: 100 },
        ],
      }),
    );
    await openTools(user);
    await user.click(await screen.findByRole("button", { name: "Add people" }));

    expect(server.latest.emittedEvents("admin:crowd:add")).toEqual([
      { people: 20, role: "guest", slug: "admin-lab" },
    ]);

    const amount = screen.getByRole("textbox", {
      name: "People to add",
    });

    await user.clear(amount);
    await user.type(amount, "6");
    await user.click(screen.getByRole("button", { name: "Add people" }));

    expect(server.latest.emittedEvents("admin:crowd:add")).toEqual([
      { people: 20, role: "guest", slug: "admin-lab" },
      { people: 6, role: "guest", slug: "admin-lab" },
    ]);
  });

  it("starts from the box with Enter, and takes no more than the room holds", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    const { user } = setup(server);

    await enterTestLab(user);
    await openTools(user);

    const amount = await screen.findByRole("textbox", {
      name: "People to add",
    });

    for (const wrong of ["11", "0", "", "ten", "2.5"]) {
      await user.clear(amount);
      if (wrong) await user.type(amount, wrong);

      await user.click(screen.getByRole("button", { name: "Add people" }));
      expect(amount).toHaveAttribute("aria-invalid", "true");
      expect(server.latest.emittedEvents("admin:crowd:add")).toEqual([]);
    }

    await user.clear(amount);
    await user.type(amount, "10{Enter}");

    expect(server.latest.emittedEvents("admin:crowd:add")).toEqual([
      { people: 10, role: "guest", slug: "admin-lab" },
    ]);
  });

  it("drops the message that the room is full once its count shows room", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    server.acks["room:join"] = () => ({ ok: false, error: "room_full" });
    const { user } = setup(server);

    await signIn(user);
    await user.click(
      await screen.findByRole("link", { name: "Join Testing room" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This room is full.",
    );

    const count = (people: number) =>
      act(() =>
        server.latest.serverEmit("admin:count", {
          roomSlug: "admin-lab",
          count: people,
        }),
      );

    await count(10);
    expect(screen.getByRole("alert")).toBeVisible();

    await count(9);
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("shows how it stands, and can be paused, carried on and stopped", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    const { user } = setup(server);

    await enterTestLab(user);
    await told(server, "running", 7, 25);
    await openTools(user);

    expect(await screen.findByText(/Running · 7 of 25/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add people" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Pause" }));

    expect(server.latest.emittedEvents("admin:crowd:pause")).toHaveLength(1);

    await told(server, "paused", 7, 25);
    expect(screen.getByRole("region", { name: "Admin tools" })).toBeVisible();
    await user.click(await screen.findByRole("button", { name: "Carry on" }));

    expect(server.latest.emittedEvents("admin:crowd:resume")).toHaveLength(1);

    await told(server, "running", 7, 25);
    expect(screen.getByRole("region", { name: "Admin tools" })).toBeVisible();
    await user.click(
      await screen.findByRole("button", { name: "Stop and send them away" }),
    );

    expect(server.latest.emittedEvents("admin:crowd:stop")).toHaveLength(1);
    await told(server, "stopped", 0, 0);
    expect(screen.getByRole("region", { name: "Admin tools" })).toBeVisible();
  });

  it("sends mixed-crowd guests through the same approval as members", async () => {
    stubLogin("admin-token", "Ada Admin");
    const { user, server } = setup(
      makeFakeServer({
        others: [
          {
            guestId: "fake-mixed-member",
            nickname: "Mixed Member",
            role: "member",
            avatar: "other",
          },
          {
            guestId: "fake-mixed-guest",
            nickname: "Mixed Guest",
            role: "guest",
            avatar: "other",
          },
        ],
      }),
    );
    await enterTestLab(user);
    await openTools(user);
    act(() =>
      server.latest.serverEmit("crowd:state", {
        roomSlug: "admin-lab",
        status: "running",
        people: 2,
        target: 2,
        role: "member",
      }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("checkbox", { name: "Simulate member profiles" }),
      ).toBeChecked(),
    );
    await user.click(screen.getByRole("button", { name: "Show room members" }));
    await user.click(
      screen.getByRole("button", { name: "Message Mixed Member" }),
    );
    expect(
      await screen.findByRole("textbox", { name: "Your first message" }),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Back to room" }));
    await user.click(screen.getByRole("button", { name: "Show room members" }));
    await user.click(
      screen.getByRole("button", { name: "Message Mixed Guest" }),
    );
    expect(
      await screen.findByRole("textbox", { name: "Your first message" }),
    ).toBeVisible();
  });

  it("keeps batch selections independent of server updates and accounts for pending arrivals", async () => {
    stubLogin("admin-token", "Ada Admin");
    const { user, server } = setup();
    await enterTestLab(user);
    await openTools(user);
    const accountType = screen.getByRole("button", {
      name: "Account type for Add people",
    });
    const amount = screen.getByRole("textbox", { name: "People to add" });
    const add = screen.getByRole("button", { name: "Add people" });
    await user.click(accountType);
    await user.click(screen.getByRole("option", { name: "Members" }));
    await user.clear(amount);
    await user.type(amount, "2{Enter}");
    await user.click(accountType);
    await user.click(screen.getByRole("option", { name: "Guests" }));
    act(() =>
      server.latest.serverEmit("crowd:state", {
        roomSlug: "admin-lab",
        status: "running",
        people: 1,
        target: 2,
        role: "member",
      }),
    );
    expect(accountType).toHaveTextContent("Guests");
    await user.clear(amount);
    await user.type(amount, "3{Enter}");
    expect(server.latest.emittedEvents("admin:crowd:add")).toEqual([
      { people: 2, role: "member", slug: "admin-lab" },
      { people: 3, role: "guest", slug: "admin-lab" },
    ]);
    await told(server, "running", 2, 5);
    expect(screen.getByText("Available places: 5")).toBeVisible();
    await user.clear(amount);
    await user.type(amount, "6");
    await user.click(add);
    expect(amount).toBeInvalid();
    expect(server.latest.emittedEvents("admin:crowd:add")).toHaveLength(2);
    await told(server, "running", 2, 10);
    expect(add).toBeDisabled();
    expect(screen.getByText("Available places: 0")).toBeVisible();
    act(() =>
      server.latest.serverEmit("crowd:state", {
        roomSlug: "admin-lab",
        status: "stopped",
        people: 0,
        target: 0,
        role: "member",
      }),
    );
    expect(accountType).toHaveTextContent("Guests");
    await user.clear(amount);
    await user.type(amount, "5{Enter}");
    expect(server.latest.emittedEvents("admin:crowd:add").at(-1)).toEqual({
      people: 5,
      role: "guest",
      slug: "admin-lab",
    });
  });

  it("adds another batch while running without changing the existing crowd's account type", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    const { user } = setup(server);

    await enterTestLab(user);
    await told(server, "running", 2, 2);
    await openTools(user);

    const amount = await screen.findByRole("textbox", {
      name: "People to add",
    });

    await user.clear(amount);
    await user.type(amount, "5");
    await user.click(screen.getByRole("button", { name: "Add people" }));

    expect(server.latest.emittedEvents("admin:crowd:add")).toEqual([
      { people: 5, role: "guest", slug: "admin-lab" },
    ]);
    expect(screen.getByRole("button", { name: "Pause" })).toBeVisible();
  });
});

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

import { saveModerator, saveSession } from "./session";
import {
  ROOMS,
  setup,
  stubRooms,
  message,
  fillBox,
  selectText,
} from "./test/app";
import { FakeSocket, makeFakeServer } from "./test/fakeSocket";
import type { MemberScenario } from "./memberSimulation";

beforeEach(() => {
  stubRooms();
});

function stubLogin(token: string, name: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.endsWith("/moderator/login")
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
        : { ok: true, json: async () => ROOMS },
    ),
  );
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
  await user.click(await screen.findByRole("button", { name: "Join General" }));
}

async function openTools(user: ReturnType<typeof userEvent.setup>) {
  const toggle = await screen.findByRole("button", { name: "Admin tools" });
  if (toggle.getAttribute("aria-expanded") !== "true") await user.click(toggle);
  const panel = await screen.findByRole("region", { name: "Admin tools" });
  for (const section of panel.querySelectorAll("details")) {
    const summary = section.querySelector("summary");
    if (!section.open && summary && !section.parentElement?.closest("details"))
      await user.click(summary);
  }
}

async function simulateMemberAction(
  user: ReturnType<typeof userEvent.setup>,
  scenario: MemberScenario,
) {
  const dialog = screen.queryByRole("dialog");
  if (dialog) {
    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  }
  await openTools(user);
  if (!screen.queryByRole("combobox", { name: "Simulated action" }))
    await user.click(screen.getByRole("button", { name: "Test controls" }));
  await user.selectOptions(
    screen.getByRole("combobox", { name: "Simulated action" }),
    scenario,
  );
  await user.click(screen.getByRole("button", { name: "Trigger action" }));
  expect(screen.getByRole("region", { name: "Admin tools" })).toBeVisible();
}

// Into the test lab, from the list of rooms.
async function enterTestLab(user: ReturnType<typeof userEvent.setup>) {
  await signIn(user);
  await user.click(
    await screen.findByRole("button", { name: "Join Test lab" }),
  );
  await screen.findByRole("heading", { name: "Test lab", level: 2 });
}

describe("the admin's rooms", () => {
  it("are in the list of rooms for an admin, and not for a moderator", async () => {
    stubLogin("signed-token", "Ada Mod");
    const { user } = setup();

    await signIn(user);
    await screen.findByRole("button", { name: "Account menu: Ada Mod" });

    expect(screen.getByRole("button", { name: "Join General" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Join Test lab" })).toBeNull();
  });

  it("are in the list of rooms for an admin, which goes into one", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    const { user } = setup(server);

    await signIn(user);

    expect(
      await screen.findByRole("button", { name: "Join Test lab" }),
    ).toBeVisible();

    // First in the list, before the real rooms.
    const joins = screen
      .getAllByRole("button", { name: /^Join / })
      .map((button) => button.getAttribute("aria-label"));

    expect(joins[0]).toBe("Join Test lab");

    await user.click(screen.getByRole("button", { name: "Join Test lab" }));

    await waitFor(() =>
      expect(server.latest.emittedEvents("room:join")).toContainEqual({
        slug: "admin-lab",
      }),
    );
    expect(
      await screen.findByRole("heading", { name: "Test lab", level: 2 }),
    ).toBeInTheDocument();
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
      expect(
        screen.getByRole("region", { name: "Public rooms" }),
      ).toBeVisible();
      expect(screen.queryByRole("button", { name: "Join General" })).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Join Test lab" }),
      ).toBeNull();

      await act(async () => restoreSession!());

      expect(
        await screen.findByRole("button", { name: "Join Test lab" }),
      ).toBeVisible();
      expect(
        screen.getByRole("button", { name: "Join General" }),
      ).toBeVisible();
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

  it("brings an admin back into a test room, which the list of rooms does not have until they are connected", async () => {
    stubLogin("admin-token", "Ada Admin");
    saveSession({ nickname: "Ada Admin", token: "admin-token" });
    window.history.replaceState(null, "", "/rooms/admin-lab");
    const server = makeFakeServer();

    setup(server);

    expect(
      await screen.findByRole("heading", { name: "Test lab", level: 2 }),
    ).toBeInTheDocument();
    expect(server.createSocket.mock.calls[0]?.slice(0, 2)).toEqual([
      "Ada Admin",
      "admin-token",
    ]);
    expect(server.latest.emittedEvents("room:join")).toEqual([
      { slug: "admin-lab" },
    ]);
  });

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
  it("can introduce themselves to an offline simulated member from room history", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer({ others: [] });
    server.acks["room:join"] = () => ({
      ok: true,
      history: [
        message({
          roomSlug: "admin-lab",
          guestId: "fake-offline-member",
          nickname: "Offline Member",
          role: "member",
          text: "Hello from earlier",
        }),
      ],
    });
    const { user } = setup(server);
    await enterTestLab(user);
    await user.click(
      within(await screen.findByRole("log")).getByRole("button", {
        name: "Offline Member",
      }),
    );
    const profile = await screen.findByRole("dialog", {
      name: "Simulation: Member profile",
    });
    await user.click(
      await within(profile).findByRole("button", { name: "Message" }),
    );
    const box = await screen.findByRole("textbox", {
      name: "Introduce yourself",
    });
    await user.type(box, "Hello from the test lab");
    await user.click(
      screen.getByRole("button", { name: "Send message request" }),
    );
    expect(
      await screen.findByText(
        "Request sent. Awaiting a response from Offline Member.",
      ),
    ).toBeVisible();
    expect(server.latest.emittedEvents("dm:send")).toEqual([]);
    expect(
      vi
        .mocked(fetch)
        .mock.calls.some(([url]) => String(url).endsWith("/members")),
    ).toBe(false);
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
      name: "Simulation: Member profile",
    });
    expect(
      await within(profile).findByRole("button", { name: "Message" }),
    ).toBeEnabled();
  });

  it("does not offer offline guest messaging", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer({ others: [] });
    server.acks["room:join"] = () => ({
      ok: true,
      history: [
        message({
          roomSlug: "admin-lab",
          guestId: "fake-offline-guest",
          nickname: "Offline Guest",
          role: "guest",
          text: "Guest from earlier",
        }),
      ],
    });
    const { user } = setup(server);
    await enterTestLab(user);
    await user.click(
      within(await screen.findByRole("log")).getByRole("button", {
        name: "Offline Guest",
      }),
    );
    const profile = await screen.findByRole("dialog", {
      name: "Profile: Offline Guest",
    });
    expect(
      within(profile).getByRole("button", { name: "Message" }),
    ).toBeDisabled();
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
    await user.click(
      screen.getByRole("checkbox", { name: "Simulate member profiles" }),
    );
    await user.keyboard("{Escape}");
    const roomBox = await screen.findByRole("textbox", { name: "Message" });
    fillBox(roomBox, "Room draft");
    const people = within(
      screen.getByRole("list", { name: "People in this room" }),
    );
    await user.click(
      people.getByRole("button", { name: "Message Test Person" }),
    );
    const introduction = await screen.findByRole("textbox", {
      name: "Introduce yourself",
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(introduction.closest(".chat-slide-forward")).not.toBeNull();
    expect(screen.queryByText("0/500")).not.toBeInTheDocument();
    await user.type(introduction, "Private draft");
    await user.click(screen.getAllByRole("button", { name: "Test Person" })[0]);
    const profile = await screen.findByRole("dialog", {
      name: "Simulation: Member profile",
    });
    await user.click(
      within(profile).getByRole("button", { name: "Back to conversation" }),
    );
    expect(
      await screen.findByRole("textbox", { name: "Introduce yourself" }),
    ).toHaveDraft("Private draft");
    await user.click(screen.getByRole("button", { name: "Back to the room" }));
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveTextContent(
      "Room draft",
    );
    expect(roomBox.closest(".chat-slide-back")).not.toBeNull();
    await user.click(
      people.getByRole("button", { name: "Profile: Test Person" }),
    );
    const reopenedProfile = await screen.findByRole("dialog", {
      name: "Simulation: Member profile",
    });
    await user.click(
      within(reopenedProfile).getByRole("button", { name: "Message" }),
    );
    expect(
      await screen.findByRole("textbox", { name: "Introduce yourself" }),
    ).toHaveDraft("Private draft");
    expect(server.latest.emittedEvents("dm:send")).toEqual([]);
  });

  it("selects member names in the room composer while avatars open profiles and sends obey consent", async () => {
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
    await user.click(
      screen.getByRole("checkbox", { name: "Simulate member profiles" }),
    );
    await user.keyboard("{Escape}");
    const people = within(
      await screen.findByRole("list", { name: "People in this room" }),
    );
    await user.click(people.getByRole("button", { name: /^Test Person/ }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      await screen.findByRole("textbox", { name: "Message to Test Person" }),
    ).toHaveAttribute("contenteditable", "true");
    expect(screen.getByText("0/500")).toBeVisible();
    await user.click(
      people.getByRole("button", { name: "Profile: Test Person" }),
    );
    const profile = await screen.findByRole("dialog", {
      name: "Simulation: Member profile",
    });
    await user.click(within(profile).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(
      screen.getByRole("button", { name: "Stop writing privately" }),
    );
    act(() =>
      server.latest.serverEmit(
        "message:new",
        message({
          ...fake,
          roomSlug: "admin-lab",
          text: "Hello from the room",
        }),
      ),
    );
    const author = within(screen.getByRole("log")).getByText("Test Person");
    await user.click(author);
    expect(screen.queryByRole("dialog")).toBeNull();
    let box = screen.getByRole("textbox", { name: "Message to Test Person" });
    const introduction = "Hello! What do you like about hiking?";
    await user.type(box, introduction);
    await user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Awaiting a response from Test Person.");
    expect(screen.getByText(introduction)).toBeVisible();
    expect(box).toHaveTextContent(/^$/);
    expect(box).toHaveAttribute("contenteditable", "false");
    await simulateMemberAction(user, "accept");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(box).toHaveAttribute("contenteditable", "true"));
    expect(screen.getByText("0/2000")).toBeVisible();
    const followUp = "A".repeat(2000);
    fillBox(box, followUp);
    expect(box).toHaveTextContent(followUp);
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(box).toHaveTextContent(/^$/));
    await user.click(screen.getByRole("button", { name: "Open private chat" }));
    const conversation = await screen.findByRole("dialog", {
      name: "Simulation: Messages",
    });
    await within(conversation).findByText(followUp);
    await user.click(
      within(conversation).getByRole("button", { name: "Close" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    box = screen.getByRole("textbox", { name: "Message to Test Person" });
    fillBox(box, "Keep this longer draft".repeat(40));
    await simulateMemberAction(user, "block");
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(box).toHaveAttribute("contenteditable", "false"),
    );
    expect(box).toHaveTextContent("Keep this longer draft".repeat(40));
    await user.click(
      screen.getByRole("button", { name: "Stop writing privately" }),
    );
    box = screen.getByRole("textbox", { name: "Message" });
    expect(box).toHaveTextContent("Keep this longer draft".repeat(40));
    expect(box).toHaveAttribute("contenteditable", "true");
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    await user.click(box);
    selectText(box, 0, "Keep this longer draft".repeat(40).length);
    await user.keyboard("{Backspace}");
    await user.type(box, "Back in the room");
    expect(box).toHaveTextContent(/^Back in the room$/);
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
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
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Simulated account type" }),
      "member",
    );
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
    await user.click(
      await screen.findByRole("button", { name: "Profile: Crowd Person" }),
    );
    const profile = await screen.findByRole("dialog", {
      name: "Simulation: Member profile",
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
    await user.click(screen.getByRole("button", { name: "Test controls" }));
    const scenario = screen.getByRole("combobox", { name: "Simulated action" });
    expect(
      within(scenario).queryByRole("option", { name: /follow/i }),
    ).toBeNull();
    await user.click(screen.getByRole("button", { name: "My member profile" }));
    const own = await screen.findByRole("dialog", {
      name: "Your profile",
    });
    await within(own).findByRole("heading", { name: "About me" });
    expect(within(own).queryByText(/following|followers/i)).toBeNull();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(within(own).getAllByRole("tab")).toHaveLength(2);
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
    await user.click(within(own).getByRole("tab", { name: "Settings" }));
    expect(
      within(own).getByRole("button", { name: "Edit profile" }),
    ).toBeVisible();
    expect(
      await within(own).findByRole("textbox", { name: "About me" }),
    ).toBeVisible();
    expect(
      vi
        .mocked(fetch)
        .mock.calls.some(([url]) => String(url).endsWith("/members")),
    ).toBe(false);
    await user.click(within(own).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await openTools(user);
    await user.click(screen.getByRole("button", { name: "Test controls" }));
    await user.click(screen.getByRole("button", { name: "Reset simulation" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("region", { name: "Admin tools" })).toBeVisible();
  });

  it("simulates member introductions, replies and blocking without sending member requests or losing chat drafts", async () => {
    stubLogin("admin-token", "Ada Admin");
    const fake = {
      guestId: "fake-profile",
      nickname: "Test Person",
      role: "member",
      avatar: "other",
    };
    const server = makeFakeServer({ others: [fake] });
    const { user } = setup(server);
    await enterTestLab(user);
    await user.type(
      await screen.findByRole("textbox", { name: "Message" }),
      "Keep my room draft",
    );
    await openTools(user);
    await simulateMemberAction(user, "receive-introduction");
    await user.click(
      within(screen.getByRole("region", { name: "Admin tools" })).getByRole(
        "button",
        { name: "Inbox" },
      ),
    );
    const inbox = await screen.findByRole("dialog", {
      name: "Simulation: Inbox",
    });
    await within(inbox).findByText(
      "I noticed we share an interest in hiking. What is your favorite trail?",
      { selector: "p" },
    );
    await user.click(within(inbox).getByRole("button", { name: "Accept" }));
    await waitFor(() =>
      expect(
        within(inbox).queryByRole("button", { name: "Accept" }),
      ).toBeNull(),
    );
    await user.click(
      await within(inbox).findByRole("button", { name: "Test Person" }),
    );
    let conversation = await screen.findByRole("dialog", {
      name: "Simulation: Messages",
    });
    await user.type(
      await within(conversation).findByRole("textbox", { name: "Message" }),
      "An accepted follow-up.",
    );
    await user.click(
      within(conversation).getByRole("button", { name: "Send" }),
    );
    await within(conversation).findByText("An accepted follow-up.");
    await simulateMemberAction(user, "receive-message");
    await user.click(
      within(screen.getByRole("region", { name: "Admin tools" })).getByRole(
        "button",
        { name: "Inbox" },
      ),
    );
    await user.click(
      await screen.findByRole("button", { name: "Test Person" }),
    );
    conversation = await screen.findByRole("dialog", {
      name: "Simulation: Messages",
    });
    await within(conversation).findByText(
      "That sounds great! Tell me more about it.",
      { selector: "p" },
    );
    await simulateMemberAction(user, "block");
    await user.click(
      within(screen.getByRole("region", { name: "Admin tools" })).getByRole(
        "button",
        { name: "Inbox" },
      ),
    );
    await screen.findByText("No accepted conversations yet.");
    await simulateMemberAction(user, "unblock");
    await user.click(
      within(screen.getByRole("region", { name: "Admin tools" })).getByRole(
        "button",
        { name: "Inbox" },
      ),
    );
    await user.click(
      await screen.findByRole("button", { name: "Test Person" }),
    );
    conversation = await screen.findByRole("dialog", {
      name: "Simulation: Messages",
    });
    await within(conversation).findByText(
      "That sounds great! Tell me more about it.",
      { selector: "p" },
    );
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveTextContent(
      "Keep my room draft",
    );
    expect(server.latest.emittedEvents("dm:send")).toHaveLength(0);
    expect(
      vi
        .mocked(fetch)
        .mock.calls.some(([url]) => String(url).endsWith("/members")),
    ).toBe(false);
    await user.click(
      screen.getByRole("button", { name: "Profile: Test Person" }),
    );
    const profile = await screen.findByRole("dialog", {
      name: "Simulation: Member profile",
    });
    await within(profile).findByRole("button", { name: "Messages" });
    await user.click(within(profile).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Show rooms" }));
    await user.click(
      await screen.findByRole("button", { name: "Join General" }),
    );
    await screen.findByRole("heading", { name: "General", level: 2 });
    expect(
      screen.getByRole("banner").querySelector('button[aria-label="Inbox"]'),
    ).toBeNull();
    await user.click(screen.getByRole("button", { name: "Show rooms" }));
    await user.click(
      await screen.findByRole("button", { name: "Join Test lab" }),
    );
    await screen.findByRole("heading", { name: "Test lab", level: 2 });
    await user.click(screen.getByRole("button", { name: "Inbox" }));
    const fresh = await screen.findByRole("dialog", {
      name: "Simulation: Inbox",
    });
    await within(fresh).findByText("No message requests right now.");
    await within(fresh).findByText("No accepted conversations yet.");
  });

  it("keeps simulation controls unavailable outside the Test lab", async () => {
    stubLogin("admin-token", "Ada Admin");
    const { user } = setup();
    await signInAndJoin(user);
    await openTools(user);
    expect(
      screen.getByRole("checkbox", { name: "Simulate member profiles" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Inbox" })).toBeDisabled();
    expect(
      screen.getByRole("banner").querySelector('button[aria-label="Inbox"]'),
    ).toBeNull();
  });

  it("keeps simulated favorites across rooms without enabling Test lab controls", async () => {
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
    await user.click(
      screen.getByRole("checkbox", { name: "Simulate member profiles" }),
    );
    await user.keyboard("{Escape}");
    await user.click(
      await screen.findByRole("button", { name: "Profile: Favorite Member" }),
    );
    const profile = await screen.findByRole("dialog", {
      name: "Simulation: Member profile",
    });
    await user.click(
      await within(profile).findByRole("button", {
        name: "Actions for Favorite Member",
      }),
    );
    await user.click(
      screen.getByRole("menuitem", { name: "Add to favorites" }),
    );
    await user.click(within(profile).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await openTools(user);
    await user.click(
      screen.getByRole("checkbox", { name: "Simulate member profiles" }),
    );
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Show rooms" }));
    await user.click(
      await screen.findByRole("button", { name: "Join General" }),
    );
    await screen.findByRole("heading", { name: "General", level: 2 });
    await user.click(
      screen.getByRole("button", { name: "Account menu: Ada Admin" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Your profile" }));
    const own = await screen.findByRole("dialog", { name: "Your profile" });
    expect(
      within(own).getByRole("button", { name: "Edit profile" }),
    ).toBeVisible();
    expect(within(own).queryByRole("tab", { name: "Settings" })).toBeNull();
    await user.click(within(own).getByRole("button", { name: "Close" }));
    const favorites = screen
      .getByRole("button", { name: "Simulation: Favorites" })
      .closest("section")!;
    const page = document.documentElement;
    const height = vi.spyOn(page, "scrollHeight", "get").mockReturnValue(3000);
    try {
      page.scrollTop = 100;
      fireEvent.scroll(window);
      await user.click(
        await within(favorites).findByRole("button", {
          name: "Message Favorite Member",
        }),
      );
      expect(
        await screen.findByRole("log", {
          name: "Direct message with Favorite Member",
        }),
      ).toBeVisible();
      expect(page.scrollTop).toBe(3000);
      page.scrollTop = 200;
      fireEvent.scroll(window);
      await user.click(
        screen.getByRole("button", { name: "Back to the room" }),
      );
      expect(page.scrollTop).toBe(3000);
    } finally {
      height.mockRestore();
      page.scrollTop = 0;
    }
    expect(
      screen.getByRole("banner").querySelector('button[aria-label="Inbox"]'),
    ).toBeNull();
    await openTools(user);
    expect(
      screen.getByRole("checkbox", { name: "Simulate member profiles" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Inbox" })).toBeDisabled();
    expect(
      vi
        .mocked(fetch)
        .mock.calls.some(([url]) => String(url).endsWith("/members")),
    ).toBe(false);
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Show rooms" }));
    await user.click(
      await screen.findByRole("button", { name: "Join Test lab" }),
    );
    await screen.findByRole("heading", { name: "Test lab", level: 2 });
    const labFavorites = screen
      .getByRole("button", { name: "Favorites" })
      .closest("section")!;
    expect(
      await within(labFavorites).findByRole("button", {
        name: "Profile: Favorite Member",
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
      within(panel).getByRole("button", { name: "Queue testing" }),
    );
    await user.click(
      within(panel).getByRole("button", { name: "Notifications" }),
    );
    expect(
      within(panel).getByRole("button", { name: "Save simulated queue" }),
    ).toBeVisible();
    expect(
      within(panel).getByRole("button", { name: "Success" }),
    ).toBeVisible();
    await user.click(
      within(panel).getByRole("button", { name: "Queue testing" }),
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
      "Add a member",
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
      { slug: "admin-lab", role: "member" },
    ]);
    expect(server.latest.emittedEvents("admin:fake:fill")).toHaveLength(1);
    expect(server.latest.emittedEvents("admin:fake:remove")).toHaveLength(1);
    expect(server.latest.emittedEvents("admin:fake:clear")).toHaveLength(1);

    await user.click(screen.getByRole("heading", { name: "Public rooms" }));
    expect(screen.getByRole("region", { name: "Admin tools" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Admin tools" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("region", { name: "Admin tools" }),
      ).not.toBeInTheDocument(),
    );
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
      await screen.findByRole("button", { name: "Join Test lab" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Queue for Test lab",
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

    await user.click(
      await screen.findByRole("button", { name: "Join General" }),
    );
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
      expect(
        await screen.findByRole("heading", { name: "Public rooms" }),
      ).toBeVisible();
      expect(screen.queryByRole("log")).not.toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent(explanation);
      expect(screen.getByRole("alert").closest(".lobby-hero")).not.toBeNull();
      expect(
        screen.getByRole("button", { name: "Account menu: Ada Admin" }),
      ).toBeVisible();
      expect(server.latest.disconnected).toBe(false);
      expect(server.createSocket).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole("button", { name: "Join General" }));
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
    expect(
      screen.getByRole("button", { name: "In this room (2 of 10)" }),
    ).toBeVisible();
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
    expect(
      screen.getByRole("button", { name: "In this room (2 of 100)" }),
    ).toBeVisible();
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

  it("starts with the number typed, 10 until another is", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    const { user } = setup(server);

    await enterTestLab(user);
    await openTools(user);
    await user.click(await screen.findByRole("button", { name: "Add people" }));

    expect(server.latest.emittedEvents("admin:crowd:add")).toEqual([
      { people: 10, role: "guest", slug: "admin-lab" },
    ]);

    const amount = screen.getByRole("textbox", {
      name: "People to add",
    });

    await user.clear(amount);
    await user.type(amount, "6");
    await user.click(screen.getByRole("button", { name: "Add people" }));

    expect(server.latest.emittedEvents("admin:crowd:add")).toEqual([
      { people: 10, role: "guest", slug: "admin-lab" },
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
      await screen.findByRole("button", { name: "Join Test lab" }),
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

  it("is counted on the Test lab's card in the list of rooms", async () => {
    stubLogin("admin-token", "Ada Admin");
    const server = makeFakeServer();
    const { user } = setup(server);

    await signIn(user);
    await screen.findByRole("button", { name: "Join Test lab" });

    const card = within(
      screen.getByRole("heading", { name: "Test lab" }).closest("li")!,
    );

    expect(card.getByText("Nobody here now")).toBeVisible();

    act(() =>
      server.latest.serverEmit("admin:count", {
        roomSlug: "admin-lab",
        count: 6,
      }),
    );

    expect(await card.findByText("6 people here now")).toBeVisible();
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

  it("keeps guests on live DMs when a mixed crowd enables member simulation", async () => {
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
    await user.click(
      screen.getByRole("button", { name: "Message Mixed Member" }),
    );
    expect(
      await screen.findByRole("textbox", { name: "Introduce yourself" }),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Back to the room" }));
    await user.click(
      screen.getByRole("button", { name: "Message Mixed Guest" }),
    );
    expect(
      await screen.findByRole("log", {
        name: "Direct message with Mixed Guest",
      }),
    ).toBeVisible();
    expect(
      screen.queryByRole("textbox", { name: "Introduce yourself" }),
    ).toBeNull();
  });

  it("keeps batch selections independent of server updates and accounts for pending arrivals", async () => {
    stubLogin("admin-token", "Ada Admin");
    const { user, server } = setup();
    await enterTestLab(user);
    await openTools(user);
    const accountType = screen.getByRole("combobox", {
      name: "Simulated account type",
    });
    const amount = screen.getByRole("textbox", { name: "People to add" });
    const add = screen.getByRole("button", { name: "Add people" });
    await user.selectOptions(accountType, "member");
    await user.clear(amount);
    await user.type(amount, "2{Enter}");
    await user.selectOptions(accountType, "guest");
    act(() =>
      server.latest.serverEmit("crowd:state", {
        roomSlug: "admin-lab",
        status: "running",
        people: 1,
        target: 2,
        role: "member",
      }),
    );
    expect(accountType).toHaveValue("guest");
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
    expect(accountType).toHaveValue("guest");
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

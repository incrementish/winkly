import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MotionGlobalConfig } from "motion/react";

import * as notificationSound from "./notificationSound";
import { loadNotificationSound } from "./preferences";
import { NotificationSoundSettings } from "./components/notifications/NotificationSoundDialog/NotificationSoundDialog";
import { saveSession } from "./session";
import { makeFakeServer } from "./test/fakeSocket";

import { setup, stubRooms } from "./test/app";
import {
  bob,
  carol,
  ada,
  dm,
  fromMe,
  present,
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

it("offers a room back button only when the private chat was opened from the room", async () => {
  saveSession({ nickname: "Alice" });
  window.history.replaceState(null, "", "/rooms/general");
  const server = makeFakeServer({ others: [bob, carol] });
  const { user } = setup(server);
  await screen.findByRole("log", { name: "General" });
  present(server, [bob, carol]);
  receive(server, dm());
  receive(
    server,
    dm({ fromGuestId: carol.guestId, fromNickname: carol.nickname }),
  );

  await user.click(people().getByRole("button", { name: "Message Bob" }));
  const back = await screen.findByRole("button", { name: "Back to room" });
  expect(back).toBeVisible();
  await user.click(back);
  expect(screen.getByRole("log", { name: "General" })).toBeVisible();

  await user.click(people().getByRole("button", { name: "Message Bob" }));
  await screen.findByRole("button", { name: "Back to room" });
  await user.click(threads().getByRole("button", { name: "Message Carol" }));
  await screen.findByRole("heading", { name: "Carol", level: 2 });
  expect(screen.queryByRole("button", { name: "Back to room" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Back to chats" })).toBeNull();
});

it("does not offer a room back button when opening a chat from the room list", async () => {
  saveSession({ nickname: "Alice" });
  window.history.replaceState(null, "", "/rooms/general");
  const server = makeFakeServer({ others: [bob] });
  const { user } = setup(server);
  await screen.findByRole("log", { name: "General" });
  present(server, [bob]);
  receive(server, dm());
  const sidebar = screen.getByRole("complementary", { name: "Chats" });
  const heading = within(sidebar).getByRole("heading", {
    name: "Chats",
  }).parentElement!;
  await user.click(within(heading).getByRole("button", { name: "Rooms" }));
  await screen.findByRole("region", { name: "Explore rooms" });
  await user.click(threads().getByRole("button", { name: "Message Bob" }));
  await screen.findByRole("heading", { name: "Bob", level: 2 });
  expect(screen.queryByRole("button", { name: "Back to room" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Back to chats" })).toBeNull();
});

it("opens the rooms overview at home from a guest conversation", async () => {
  const { user, server } = await enter();
  await user.click(people().getByRole("button", { name: "Message Bob" }));
  await screen.findByRole("log", { name: "Private chat with Bob" });

  await user.click(screen.getByRole("link", { name: "Winkly home" }));

  expect(
    await screen.findByRole("region", { name: "Explore rooms" }),
  ).toBeVisible();
  expect(window.location.pathname).toBe("/");
  await waitFor(() => expect(document.title).toBe("Winkly"));
  expect(server.latest.emittedEvents("room:leave")).toEqual([]);
  await user.click(screen.getByRole("button", { name: /^Open General/ }));
  expect(await screen.findByRole("log", { name: "General" })).toBeVisible();
  expect(window.location.pathname).toBe("/rooms/general");
});

it("keeps the private chat visible until it has slid out toward home", async () => {
  const { user } = await enter();
  await user.click(people().getByRole("button", { name: "Message Bob" }));
  await screen.findByRole("log", { name: "Private chat with Bob" });
  const column = document.querySelector<HTMLElement>("[data-chat-view]")!;
  const previous = MotionGlobalConfig.skipAnimations;
  MotionGlobalConfig.skipAnimations = false;
  try {
    fireEvent.click(screen.getByRole("link", { name: "Winkly home" }));
    expect(
      column.querySelector('[aria-label="Private chat with Bob"]'),
    ).not.toBeNull();
    expect(
      column.querySelector('[aria-label="General"]')?.closest("[hidden]"),
    ).not.toBeNull();
    await waitFor(
      () =>
        expect(
          column.querySelector('[aria-label="Private chat with Bob"]'),
        ).toBeNull(),
      { timeout: 5000 },
    );
    expect(window.location.pathname).toBe("/");
  } finally {
    MotionGlobalConfig.skipAnimations = previous;
  }
});

it("opens the room if home is interrupted before the private chat slides out", async () => {
  const { user } = await enter();
  await user.click(people().getByRole("button", { name: "Message Bob" }));
  await screen.findByRole("log", { name: "Private chat with Bob" });
  const previous = MotionGlobalConfig.skipAnimations;
  MotionGlobalConfig.skipAnimations = false;
  try {
    fireEvent.click(screen.getByRole("link", { name: "Winkly home" }));
    fireEvent.click(screen.getByRole("button", { name: /^Open General/ }));
    await waitFor(() =>
      expect(screen.getByRole("log", { name: "General" })).toBeVisible(),
    );
    expect(
      screen.queryByRole("log", { name: "Private chat with Bob" }),
    ).toBeNull();
  } finally {
    MotionGlobalConfig.skipAnimations = previous;
  }
});

it("opens another private chat if home is interrupted during the slide", async () => {
  const { user, server } = await enter();
  receive(server, dm());
  receive(
    server,
    dm({ fromGuestId: carol.guestId, fromNickname: carol.nickname }),
  );
  await user.click(threads().getByRole("button", { name: "Message Bob" }));
  await screen.findByRole("log", { name: "Private chat with Bob" });
  const previous = MotionGlobalConfig.skipAnimations;
  MotionGlobalConfig.skipAnimations = false;
  try {
    fireEvent.click(screen.getByRole("link", { name: "Winkly home" }));
    fireEvent.click(threads().getByRole("button", { name: "Message Carol" }));
    expect(
      await screen.findByRole("log", { name: "Private chat with Carol" }),
    ).toBeVisible();
    expect(new URLSearchParams(window.location.search).get("chat")).toBe(
      "direct:guest-carol",
    );
  } finally {
    MotionGlobalConfig.skipAnimations = previous;
  }
});

it("switches between the room and a guest conversation without losing the room draft", async () => {
  const { user } = await enter();
  const roomBox = screen.getByRole("textbox", { name: "Message" });
  await user.type(roomBox, "Keep this room draft");
  await user.click(people().getByRole("button", { name: "Message Bob" }));
  const privateBox = await screen.findByRole("textbox", {
    name: "Message to Bob",
  });
  expect(privateBox.closest(".chat-slide-forward")).toBeNull();
  await user.type(privateBox, "Keep this private draft");
  const header = screen
    .getByRole("heading", { name: "Bob", level: 2 })
    .closest("header")!;
  await user.click(
    within(header).getAllByRole("button", { name: "Actions for Bob" })[0]!,
  );
  await user.click(
    await screen.findByRole("menuitem", { name: "View profile" }),
  );
  const profile = await screen.findByRole("dialog", { name: "Profile: Bob" });
  expect(privateBox).toBeInTheDocument();
  await user.click(within(profile).getByRole("button", { name: "Close" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(privateBox).toBeVisible();
  expect(privateBox).toHaveTextContent("Keep this private draft");
  await returnToRoom(user);
  expect(screen.getByRole("textbox", { name: "Message" })).toHaveTextContent(
    "Keep this room draft",
  );
  expect(roomBox.closest(".chat-slide-back")).toBeNull();
});

it("counts new private messages while hovering a message", async () => {
  const { user, server } = await enter();
  receive(server, dm({ text: "First private message" }));
  await user.click(people().getByRole("button", { name: "Message Bob" }));
  const first = await log("Bob").findByText("First private message");
  fireEvent.pointerOver(first, { pointerType: "mouse" });
  receive(server, dm({ text: "Second private message" }));
  expect(await screen.findByText("1 new message")).toBeVisible();
  fireEvent.pointerOut(first, {
    pointerType: "mouse",
    relatedTarget: document.body,
  });
  await waitFor(() => expect(screen.queryByText("1 new message")).toBeNull());
});

it("shows the partner in the header and each private message's time above it", async () => {
  const { user, server } = await enter();
  const firstTime = "2024-01-01T10:00:00.000Z";
  const secondTime = "2024-01-01T10:01:00.000Z";
  receive(server, dm({ text: "First from Bob", sentAt: firstTime }));
  receive(server, dm({ text: "Second from Bob", sentAt: secondTime }));
  await user.click(people().getByRole("button", { name: "Message Bob" }));
  const first = await log("Bob").findByText("First from Bob");
  const second = log("Bob").getByText("Second from Bob");
  const header = screen
    .getByRole("heading", { name: "Bob" })
    .closest("header")!;
  expect(
    within(header).getAllByRole("button", { name: "Actions for Bob" })[0],
  ).toBeVisible();
  const row = first.closest("li")!;
  expect(row.querySelector("[data-message-avatar]")).toBeInTheDocument();
  expect(within(row).queryByText("Bob")).toBeNull();
  for (const [message, sentAt] of [
    [first, firstTime],
    [second, secondTime],
  ] as const) {
    const bubble = message.closest("[data-message-id]")!;
    expect(bubble).toHaveAttribute("tabindex", "0");
    const time = bubble.closest("[data-message]")!.querySelector("time")!;
    expect(time).toHaveAttribute("datetime", sentAt);
    expect(time.closest("[data-bar]")).toHaveClass("bottom-full");
  }
});

it("starts at the bottom when entering guest chats and returning to the room", async () => {
  const height = vi
    .spyOn(HTMLElement.prototype, "scrollHeight", "get")
    .mockReturnValue(3000);
  try {
    const { user } = await enter();
    const viewport = (name: string) =>
      screen
        .getByRole("log", { name })
        .closest<HTMLElement>("[data-overlayscrollbars-viewport]")!;
    const roomViewport = viewport("General");
    roomViewport.scrollTop = 100;
    fireEvent.scroll(roomViewport);
    await user.click(people().getByRole("button", { name: "Message Bob" }));
    const privateViewport = viewport("Private chat with Bob");
    expect(privateViewport.scrollTop).toBe(3000);
    privateViewport.scrollTop = 200;
    fireEvent.scroll(privateViewport);
    await returnToRoom(user);
    expect(viewport("General").scrollTop).toBe(3000);
  } finally {
    height.mockRestore();
  }
});

describe("private-message notification sounds", () => {
  beforeEach(() => {
    vi.spyOn(notificationSound, "playNotificationSound").mockResolvedValue();
  });
  afterEach(() => vi.restoreAllMocks());

  it.each(["loading", "saving", "saved"] as const)(
    "keeps successful settings synchronization quiet (%s)",
    (status) => {
      render(
        <NotificationSoundSettings
          value={{ enabled: false, volume: 0.5 }}
          onChange={() => {}}
          status={status}
        />,
      );
      expect(screen.getAllByRole("status")).toHaveLength(1);
      expect(screen.getByRole("status")).toHaveTextContent("50%");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    },
  );

  it.each(["load-error", "save-error"] as const)(
    "shows a retryable settings failure (%s)",
    (status) => {
      const retry = vi.fn();
      render(
        <NotificationSoundSettings
          value={{ enabled: false, volume: 0.5 }}
          onChange={() => {}}
          status={status}
          onRetry={retry}
        />,
      );
      expect(screen.getByRole("alert")).toHaveTextContent(
        status === "load-error"
          ? "Could not load sound settings."
          : "Could not save sound settings.",
      );
      fireEvent.click(screen.getByRole("button", { name: /retry|try again/i }));
      expect(retry).toHaveBeenCalledOnce();
    },
  );

  async function openSettings(user: Awaited<ReturnType<typeof enter>>["user"]) {
    await user.click(
      screen.getByRole("button", { name: "Account menu: Alice" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Settings" }));
    return screen.findByRole("checkbox", { name: "Private message sounds" });
  }

  it("offers sectioned settings before joining or signing in", async () => {
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: "Settings" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(
      await screen.findByRole("dialog", { name: "Settings" }),
    ).toBeVisible();
    expect(screen.getByRole("heading", { name: "General" })).toBeVisible();
    expect(
      screen.getByRole("heading", { name: "Chat activity" }),
    ).toBeVisible();
    expect(
      screen.getByRole("heading", { name: "Notification sounds" }),
    ).toBeVisible();
    expect(screen.getByRole("radio", { name: "English" })).toBeChecked();
    expect(screen.getByRole("dialog", { name: "Settings" })).toHaveFocus();
    expect(
      screen.getByRole("checkbox", { name: "Private message sounds" }),
    ).not.toHaveFocus();
    expect(
      screen.getByRole("checkbox", {
        name: "Show a message in the chat when someone joins or leaves the room.",
      }),
    ).not.toBeChecked();
  });

  it("allows volume adjustment and previews while notification sounds are off", async () => {
    const { user } = await enter();
    expect(await openSettings(user)).not.toBeChecked();
    const volume = screen.getByRole("slider", { name: "Volume" });
    expect(volume).toBeEnabled();
    expect(volume).toHaveValue("50");
    fireEvent.change(volume, { target: { value: "25" } });
    expect(loadNotificationSound().volume).toBe(0.25);
    expect(volume).toHaveAttribute("aria-valuetext", "25%");
    expect(screen.getByRole("button", { name: "Preview sound" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Preview sound" }));
    expect(notificationSound.playNotificationSound).toHaveBeenCalledWith({
      preview: true,
    });
    expect(loadNotificationSound().enabled).toBe(false);
  });

  it("opens category settings instead of a private-only menu toggle", async () => {
    const { user } = await enter();
    await user.click(
      screen.getByRole("button", { name: "Account menu: Alice" }),
    );
    expect(
      screen.queryByRole("menuitem", {
        name: "Private message sounds",
      }),
    ).not.toBeInTheDocument();
    const items = screen.getAllByRole("menuitem");
    expect(
      items.indexOf(screen.getByRole("menuitem", { name: "Settings" })),
    ).toBe(
      items.indexOf(screen.getByRole("menuitem", { name: "Your profile" })) + 1,
    );
    expect(
      screen.queryByRole("menuitem", { name: "Joins and leaves" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "English" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("menuitem", { name: "Settings" }));
    expect(
      screen.getByRole("checkbox", { name: "Private message sounds" }),
    ).not.toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "Warnings" }),
    ).not.toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "People joining" }),
    ).not.toBeChecked();
  });

  it("enables sound, remembers volume and offers a preview", async () => {
    const { user } = await enter();
    await user.click(await openSettings(user));
    const volume = screen.getByRole("slider", { name: "Volume" });
    expect(volume).toBeEnabled();
    fireEvent.change(volume, { target: { value: "25" } });
    expect(loadNotificationSound()).toEqual({
      enabled: true,
      volume: 0.25,
      sound: "chime",
    });
    expect(volume).toHaveAttribute("aria-valuetext", "25%");
    await user.click(screen.getByRole("button", { name: "Preview sound" }));
    expect(notificationSound.playNotificationSound).toHaveBeenCalledTimes(1);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await openSettings(user)).toBeChecked();
    expect(screen.getByRole("slider", { name: "Volume" })).toHaveValue("25");
    fireEvent.change(screen.getByRole("slider", { name: "Volume" }), {
      target: { value: "0" },
    });
    expect(screen.getByRole("button", { name: "Preview sound" })).toBeEnabled();
    await user.click(
      screen.getByRole("checkbox", { name: "Private message sounds" }),
    );
    expect(loadNotificationSound()).toEqual({
      enabled: false,
      volume: 0,
      sound: "chime",
    });
  });

  it("enables warnings and joins independently and saves their chosen sounds", async () => {
    const { user } = await enter();
    await openSettings(user);
    await user.click(screen.getByRole("checkbox", { name: "Warnings" }));
    await user.click(
      screen.getByRole("button", { name: "Sound for Warnings" }),
    );
    await user.click(await screen.findByRole("option", { name: "Bell" }));
    await user.click(screen.getByRole("checkbox", { name: "People joining" }));
    await user.click(
      screen.getByRole("button", { name: "Sound for People joining" }),
    );
    await user.click(await screen.findByRole("option", { name: "Wood" }));
    fireEvent.change(screen.getByRole("slider", { name: "Volume" }), {
      target: { value: "30" },
    });
    expect(loadNotificationSound()).toEqual({
      enabled: false,
      volume: 0.3,
      warnings: { enabled: true, sound: "bell" },
      joins: { enabled: true, sound: "wood" },
    });
    await user.click(screen.getByRole("button", { name: "Preview Warnings" }));
    expect(notificationSound.playNotificationSound).toHaveBeenLastCalledWith({
      preview: true,
      kind: "warnings",
    });
    await user.click(screen.getByRole("checkbox", { name: "Warnings" }));
    expect(screen.getByRole("slider", { name: "Volume" })).toBeEnabled();
    expect(
      screen.getByRole("checkbox", { name: "People joining" }),
    ).toBeChecked();
  });

  it("notifies only for new live joins and valid warnings without duplicate alerts", async () => {
    const { server } = await enter();
    vi.mocked(notificationSound.playNotificationSound).mockClear();
    const joined = {
      id: "bob-arrives",
      roomSlug: "general",
      event: "joined",
      guestId: bob.guestId,
      nickname: "Bob",
      sentAt: new Date().toISOString(),
    };
    act(() => {
      server.latest.serverEmit("room:event", joined);
      server.latest.serverEmit("room:event", joined);
      server.latest.serverEmit("room:event", {
        ...joined,
        id: "self",
        guestId: "guest-me",
      });
      server.latest.serverEmit("room:event", {
        ...joined,
        id: "elsewhere",
        roomSlug: "music",
      });
      server.latest.serverEmit("room:event", {
        ...joined,
        id: "left",
        event: "left",
      });
      server.latest.serverEmit("idle:warning", { remainingMs: 60_000 });
      server.latest.serverEmit("idle:warning", { remainingMs: 59_000 });
      server.latest.serverEmit("idle:warning", { remainingMs: 0 });
    });
    expect(
      vi.mocked(notificationSound.playNotificationSound).mock.calls,
    ).toEqual([[{ kind: "joins" }], [{ kind: "warnings" }]]);
    act(() => {
      server.latest.serverEmit("idle:cleared", undefined);
      server.latest.serverEmit("idle:warning", { remainingMs: 60_000 });
      server.latest.serverEmit("kicked", { reason: "banned" });
    });
    expect(notificationSound.playNotificationSound).toHaveBeenCalledTimes(4);
  });

  it("notifies once for new incoming messages, not duplicates, own messages or malformed events", async () => {
    const { server } = await enter();
    const incoming = dm();
    receive(server, incoming);
    receive(server, incoming);
    receive(server, fromMe(bob, "my reply"));
    act(() => server.latest.serverEmit("dm:new", { text: "invalid" }));
    expect(notificationSound.playNotificationSound).toHaveBeenCalledTimes(1);
  });

  it("notifies for a new message even when its conversation is open", async () => {
    const { user, server } = await enter();
    await user.click(people().getByRole("button", { name: "Message Bob" }));
    receive(server, dm());
    expect(notificationSound.playNotificationSound).toHaveBeenCalledTimes(1);
  });

  it("respects muting and unmuting a conversation", async () => {
    const { user, server } = await enter();
    receive(server, dm());
    vi.mocked(notificationSound.playNotificationSound).mockClear();
    await threadAction(user, "Bob", "Stop notifications from Bob");
    receive(server, dm({ text: "muted arrival" }));
    expect(notificationSound.playNotificationSound).not.toHaveBeenCalled();
    await threadAction(user, "Bob", "Turn on notifications from Bob");
    receive(server, dm({ text: "unmuted arrival" }));
    expect(notificationSound.playNotificationSound).toHaveBeenCalledTimes(1);
  });

  it("does not notify for a blocked sender", async () => {
    const { user, server } = await enter();
    receive(server, dm({ text: "before" }));
    vi.mocked(notificationSound.playNotificationSound).mockClear();
    await threadAction(user, "Bob", "Block Bob");
    receive(server, dm());
    expect(notificationSound.playNotificationSound).not.toHaveBeenCalled();
  });
});

describe("direct messages", () => {
  describe("the conversation", () => {
    it("opens from a name in the people list, with what was said in it", async () => {
      const { user, server } = await enter();
      const socket = server.latest;
      receive(server, dm({ text: "first" }));
      receive(server, fromMe(bob, "second"));

      await user.click(people().getByRole("button", { name: "Message Bob" }));

      expect(pane("Bob")).toBeInTheDocument();
      expect(log("Bob").getByText("first")).toBeInTheDocument();
      expect(log("Bob").getByText("second")).toBeInTheDocument();
      expect(server.latest).toBe(socket);
    });

    it("opens from the list of conversations", async () => {
      const { user, server } = await enter();
      receive(server, dm());

      await user.click(threads().getByRole("button", { name: "Message Bob" }));

      expect(pane("Bob")).toBeInTheDocument();
    });

    it("takes the place of the room's messages, and the way back is clear", async () => {
      const { user } = await enter();

      await user.click(people().getByRole("button", { name: "Message Bob" }));

      expect(screen.queryByRole("textbox", { name: "Message" })).toBeNull();
      expect(screen.queryByRole("log", { name: "General" })).toBeNull();

      await returnToRoom(user);

      expect(pane("Bob")).not.toBeInTheDocument();
      expect(
        screen.getByRole("textbox", { name: "Message" }),
      ).toBeInTheDocument();
    });

    it("puts the cursor in the room's message box when going back, except after a tap", async () => {
      const { user } = await enter();
      const back = () => returnToRoom(user);

      await user.click(people().getByRole("button", { name: "Message Bob" }));
      await back();
      await waitFor(() =>
        expect(screen.getByRole("textbox", { name: "Message" })).toHaveFocus(),
      );

      await user.click(people().getByRole("button", { name: "Message Bob" }));
      document.documentElement.setAttribute("data-pointer", "touch");
      try {
        await back();
        await new Promise((resolve) => setTimeout(resolve, 100));

        expect(
          screen.getByRole("textbox", { name: "Message" }),
        ).not.toHaveFocus();
      } finally {
        document.documentElement.removeAttribute("data-pointer");
      }
    });

    it("shows who said what, and renders words as text", async () => {
      const { user, server } = await enter();
      receive(server, dm({ text: "<img src=x onerror=alert(1)>" }));
      receive(server, fromMe(bob, "my answer"));

      await user.click(people().getByRole("button", { name: "Message Bob" }));

      expect(log("Bob").queryByText("Bob")).toBeNull();
      // What the guest said is on the right and has no name, as in Teams.
      expect(log("Bob").queryByText("Alice")).toBeNull();
      expect(log("Bob").getByText("my answer").closest("li")).toHaveAttribute(
        "data-side",
        "right",
      );
      expect(
        log("Bob").getByText("<img src=x onerror=alert(1)>"),
      ).toBeInTheDocument();
      expect(document.querySelector("img[src='x']")).toBeNull();
    });

    it("shows a moderator's words in green and bold, with the label", async () => {
      const { user, server } = await enter();
      receive(
        server,
        dm({
          fromGuestId: ada.guestId,
          fromNickname: "Ada Mod",
          fromRole: "moderator",
          text: "please keep it friendly",
        }),
      );

      await user.click(
        people().getByRole("button", {
          name: "Message Ada Mod",
        }),
      );

      expect(log("Ada Mod").getByText("please keep it friendly")).toHaveClass(
        "font-bold",
        "text-green-300",
      );
      expect(log("Ada Mod").queryByText("Moderator")).toBeNull();
      expect(screen.getByText(/Moderator ·/)).toBeInTheDocument();
    });

    it("sends what was written to that person and clears the box", async () => {
      const { user, server } = await enter();
      await user.click(people().getByRole("button", { name: "Message Bob" }));

      await user.type(
        screen.getByRole("textbox", { name: "Message to Bob" }),
        "  hello Bob  ",
      );
      await user.click(screen.getByRole("button", { name: "Send" }));

      await waitFor(() =>
        expect(server.latest.emittedEvents("dm:send")).toEqual([
          { toGuestId: "guest-bob", text: "hello Bob" },
        ]),
      );
      await waitFor(() =>
        expect(
          screen.getByRole("textbox", { name: "Message to Bob" }),
        ).toHaveDraft(""),
      );
    });

    it("sends nothing when the box is empty", async () => {
      const { user, server } = await enter();
      await user.click(people().getByRole("button", { name: "Message Bob" }));

      await user.type(
        screen.getByRole("textbox", { name: "Message to Bob" }),
        "   ",
      );
      await user.click(screen.getByRole("button", { name: "Send" }));

      expect(server.latest.emittedEvents("dm:send")).toEqual([]);
    });

    it("shows the message once the server has delivered it, not before", async () => {
      const { user, server } = await enter();
      await user.click(people().getByRole("button", { name: "Message Bob" }));
      await user.type(
        screen.getByRole("textbox", { name: "Message to Bob" }),
        "hello",
      );
      await user.click(screen.getByRole("button", { name: "Send" }));
      await waitFor(() =>
        expect(server.latest.emittedEvents("dm:send")).toHaveLength(1),
      );

      expect(log("Bob").queryByText("hello")).not.toBeInTheDocument();

      receive(server, fromMe(bob, "hello"));

      expect(log("Bob").getByText("hello")).toBeInTheDocument();
    });

    it("never shows the same message twice", async () => {
      const { user, server } = await enter();
      const message = dm({ text: "once" });
      receive(server, message);
      receive(server, message);

      await user.click(people().getByRole("button", { name: "Message Bob" }));

      expect(log("Bob").getAllByText("once")).toHaveLength(1);
    });

    it("explains how long to wait, and keeps the words", async () => {
      const { user, server } = await enter();
      server.latest.acks["dm:send"] = () => ({
        ok: false,
        error: "rate_limited",
        retryAfterMs: 2_100,
      });
      await user.click(people().getByRole("button", { name: "Message Bob" }));

      await user.type(
        screen.getByRole("textbox", { name: "Message to Bob" }),
        "again",
      );
      await user.click(screen.getByRole("button", { name: "Send" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "You can send again in 3 s.",
      );
      expect(
        screen.getByRole("textbox", { name: "Message to Bob" }),
      ).toHaveDraft("again");
    });

    it("explains when the person has gone", async () => {
      const { user, server } = await enter();
      server.latest.acks["dm:send"] = () => ({
        ok: false,
        error: "user_not_found",
      });
      await user.click(people().getByRole("button", { name: "Message Bob" }));

      await user.type(
        screen.getByRole("textbox", { name: "Message to Bob" }),
        "hello?",
      );
      await user.click(screen.getByRole("button", { name: "Send" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Bob is not in this room any more.",
      );
    });

    it("clears an explanation once the next try works", async () => {
      const { user, server } = await enter();
      const answers = [
        { ok: false, error: "rate_limited", retryAfterMs: 1_000 },
        { ok: true },
      ];
      server.latest.acks["dm:send"] = () => answers.shift();
      await user.click(people().getByRole("button", { name: "Message Bob" }));
      await user.type(
        screen.getByRole("textbox", { name: "Message to Bob" }),
        "hi",
      );
      await user.click(screen.getByRole("button", { name: "Send" }));
      await screen.findByRole("alert");

      await user.click(screen.getByRole("button", { name: "Send" }));

      await waitFor(() =>
        expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
      );
    });

    it("does not carry an explanation over to another conversation", async () => {
      const { user, server } = await enter();
      server.latest.acks["dm:send"] = () => ({
        ok: false,
        error: "user_not_found",
      });
      await user.click(people().getByRole("button", { name: "Message Bob" }));
      await user.type(
        screen.getByRole("textbox", { name: "Message to Bob" }),
        "hello?",
      );
      await user.click(screen.getByRole("button", { name: "Send" }));
      await screen.findByRole("alert");
      await returnToRoom(user);

      await user.click(people().getByRole("button", { name: "Message Carol" }));

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(
        screen.getByRole("textbox", { name: "Message to Carol" }),
      ).toHaveDraft("");
    });
  });

  describe("when the other person is not there", () => {
    it("says so and does not let the guest write, until they are back", async () => {
      const { user, server } = await enter();
      receive(server, dm());
      await user.click(threads().getByRole("button", { name: "Message Bob" }));
      expect(
        screen.getByRole("textbox", { name: "Message to Bob" }),
      ).not.toBeLocked();

      present(server, [carol, ada]);

      expect(screen.getByRole("alert")).toHaveTextContent(
        "Bob is offline right now.",
      );
      expect(
        screen.queryByRole("textbox", { name: "Message to Bob" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Send" }),
      ).not.toBeInTheDocument();
      // What was said stays readable.
      expect(log("Bob").getByText("hi Alice")).toBeInTheDocument();

      present(server, [bob, carol, ada]);

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(
        screen.getByRole("textbox", { name: "Message to Bob" }),
      ).not.toBeLocked();
    });

    it("replaces the words of somebody who was banned, as in the room", async () => {
      const { user, server } = await enter();
      receive(server, dm({ text: "something nasty" }));
      receive(server, fromMe(bob, "stop that"));

      act(() =>
        server.latest.serverEmit("message:redacted", {
          roomSlug: "general",
          ids: [],
          guestIds: [bob.guestId],
        }),
      );
      present(server, [carol, ada]);
      await user.click(threads().getByRole("button", { name: "Message Bob" }));

      expect(log("Bob").queryByText("something nasty")).not.toBeInTheDocument();
      expect(log("Bob").getByText("This user was banned")).toBeInTheDocument();
      // What the guest wrote is theirs to keep.
      expect(log("Bob").getByText("stop that")).toBeInTheDocument();
    });
  });
});

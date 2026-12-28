import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MotionGlobalConfig } from "motion/react";

import {
  ROOMS,
  stubRooms,
  setup,
  joinRoom,
  leaveRoom,
  at,
  message,
  fillBox,
  anyPicture,
} from "./test/app";
import { makeFakeServer } from "./test/fakeSocket";
import {
  ME,
  bob,
  dm,
  fromMe,
  receive,
  enter as enterWithPeople,
  people,
} from "./test/direct";

beforeEach(() => {
  stubRooms();
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
});
afterEach(() => vi.restoreAllMocks());

async function browseRooms(user: Parameters<typeof joinRoom>[0]) {
  const sidebar = screen.getByRole("complementary", { name: "Chats" });
  const heading = within(sidebar).getByRole("heading", {
    name: "Chats",
  }).parentElement!;
  await user.click(within(heading).getByRole("button", { name: "Rooms" }));
}

describe("room request fixtures", () => {
  it("routes only room requests to the configured response", async () => {
    const rooms = stubRooms();
    const origin = "http://localhost:4000";
    await fetch(new Request(`${origin}/rooms`));
    expect(await (await fetch(`${origin}/auth/providers`)).json()).toEqual({
      providers: [],
    });
    expect((await fetch(new URL(`${origin}/legal`))).status).toBe(404);
    expect(rooms).toHaveBeenCalledTimes(1);
  });

  it("rejects unexpected routes and methods instead of returning room data", async () => {
    const rooms = stubRooms();
    await expect(fetch("http://localhost:4000/roomz")).rejects.toThrow(
      "Unexpected mocked request: GET /roomz",
    );
    await expect(
      fetch("http://localhost:4000/rooms", { method: "POST" }),
    ).rejects.toThrow("Unexpected mocked request: POST /rooms");
    expect(rooms).not.toHaveBeenCalled();
  });
});

describe("room interactions", () => {
  it("only adds a room after a successful message, not on joining or failure", async () => {
    const server = makeFakeServer();
    server.acks["message:send"] = () => ({ ok: false, error: "unavailable" });
    const { user } = setup(server);
    await joinRoom(user);
    await screen.findByRole("log", { name: "General" });
    const sidebar = screen.getByRole("complementary", { name: "Chats" });
    expect(
      within(sidebar).queryByRole("button", {
        name: /^(Current chat)?Casual · General/,
      }),
    ).toBeNull();

    fillBox(screen.getByRole("textbox", { name: "Message" }), "Hello");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(
      within(sidebar).queryByRole("button", {
        name: /^(Current chat)?Casual · General/,
      }),
    ).toBeNull();

    server.latest.acks["message:send"] = () => ({ ok: true });
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(
      await within(sidebar).findByRole("button", {
        name: /^(Current chat)?Casual · General/,
      }),
    ).toBeVisible();
  });

  it("allows favoriting a room before it appears in the sidebar", async () => {
    const { user } = setup();
    await joinRoom(user);
    await screen.findByRole("log", { name: "General" });
    const header = document.querySelector<HTMLElement>(
      "header[data-room-theme]",
    )!;
    await user.click(
      within(header).getByRole("button", { name: /^Actions for / }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Add favorite" }));
    const sidebar = screen.getByRole("complementary", { name: "Chats" });
    expect(
      await within(sidebar).findByRole("button", {
        name: /^(Current chat)?Casual · General/,
      }),
    ).toBeVisible();
  });

  it("adds a room only after a reaction succeeds", async () => {
    const server = makeFakeServer();
    server.acks["room:join"] = () => ({
      ok: true,
      history: [message({ id: "m1", text: "Hello from Bob" })],
    });
    server.acks["reaction:toggle"] = () => ({
      ok: false,
      error: "message_not_found",
    });
    const { user } = setup(server);
    await joinRoom(user);
    const row = (await screen.findByText("Hello from Bob")).closest("li")!;
    const sidebar = screen.getByRole("complementary", { name: "Chats" });
    const roomRow = () =>
      within(sidebar).queryByRole("button", {
        name: /^(Current chat)?Casual · General/,
      });
    await user.click(
      within(row).getByRole("button", { name: "React with 👍" }),
    );
    expect(roomRow()).toBeNull();
    server.latest.acks["reaction:toggle"] = () => ({ ok: true });
    await user.click(
      within(row).getByRole("button", { name: "React with 👍" }),
    );
    await waitFor(() => expect(roomRow()).toBeVisible());
  });
});

describe("room read checkpoints", () => {
  it("shows unread activity for a visited room and clears it when reopened", async () => {
    const epoch = "12345678-1234-1234-1234-123456789abc";
    const cursor = (sequence: number) => `${epoch}:${sequence}`;
    let generalSequence = 5;
    const server = makeFakeServer();
    server.acks["room:join"] = ({ slug }: { slug: string }) => ({
      ok: true,
      history: [],
      activityCursor: slug === "general" ? cursor(generalSequence) : null,
    });
    server.acks["room:activity"] = ({
      rooms,
    }: {
      rooms: { slug: string; cursor: string | null }[];
    }) => ({
      ok: true,
      rooms: rooms.map((room) => ({
        slug: room.slug,
        unread:
          room.slug === "general" && room.cursor === cursor(5)
            ? Math.min(generalSequence - 5, 6)
            : 0,
      })),
    });
    localStorage.setItem(
      "chatter.roomHistory",
      JSON.stringify({
        rooms: [{ slug: "general", visitedAt: new Date().toISOString() }],
        removed: [],
        favorites: [],
        muted: [],
      }),
    );
    const { user } = setup(server);
    await joinRoom(user);
    await screen.findByRole("log", { name: "General" });
    await waitFor(() =>
      expect(localStorage.getItem("chatter.roomRead:guest-me:general")).toBe(
        JSON.stringify(cursor(5)),
      ),
    );
    await leaveRoom(user);
    await user.click(
      await screen.findByRole("button", { name: /^Join Music/ }),
    );
    await screen.findByRole("log", { name: "Music" });
    generalSequence = 11;
    await user.click(
      await screen.findByRole(
        "button",
        {
          name: "Hide sidebar, More than 5 unread messages",
        },
        { timeout: 20_000 },
      ),
    );
    const toggle = screen.getByRole("button", {
      name: "Show sidebar, More than 5 unread messages",
    });
    expect(toggle).toHaveTextContent("5+");
    await user.click(toggle);
    await user.click(screen.getByRole("button", { name: /General.*here/ }));
    await screen.findByRole("log", { name: "General" });
    await waitFor(() =>
      expect(localStorage.getItem("chatter.roomRead:guest-me:general")).toBe(
        JSON.stringify(cursor(11)),
      ),
    );
    await waitFor(() => expect(screen.queryByText("5+")).toBeNull());
  });

  it("only advances in the visible room and waits for gaps", async () => {
    const epoch = "12345678-1234-1234-1234-123456789abc";
    const cursor = (sequence: number) => `${epoch}:${sequence}`;
    const server = makeFakeServer();
    server.acks["room:join"] = () => ({
      ok: true,
      history: [],
      activityCursor: cursor(5),
    });
    const { user } = setup(server);
    await user.click(
      await screen.findByRole("button", { name: /^Join General/ }),
    );
    await user.click(await screen.findByLabelText("Nickname"));
    await user.paste("Alice");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByRole("log", { name: "General" });
    const saved = () =>
      localStorage.getItem("chatter.roomRead:guest-me:general");
    await waitFor(() => expect(saved()).toBe(JSON.stringify(cursor(5))));
    expect(server.latest.emitted).toContainEqual({
      event: "room:join",
      payload: { slug: "general", includeActivity: true },
    });

    act(() => {
      server.latest.serverEmit(
        "message:new",
        message({
          text: "Seventh",
          activityCursor: cursor(7),
        }),
      );
    });
    expect(saved()).toBe(JSON.stringify(cursor(5)));
    act(() => {
      server.latest.serverEmit(
        "message:new",
        message({
          text: "Sixth",
          activityCursor: cursor(6),
        }),
      );
    });
    await waitFor(() => expect(saved()).toBe(JSON.stringify(cursor(7))));

    const visibility = vi.spyOn(document, "visibilityState", "get");
    visibility.mockReturnValue("hidden");
    fireEvent(document, new Event("visibilitychange"));
    act(() => {
      server.latest.serverEmit(
        "message:new",
        message({
          text: "While away",
          activityCursor: cursor(8),
        }),
      );
    });
    expect(saved()).toBe(JSON.stringify(cursor(7)));
    visibility.mockReturnValue("visible");
    fireEvent(document, new Event("visibilitychange"));
    await waitFor(() => expect(saved()).toBe(JSON.stringify(cursor(8))));
    visibility.mockRestore();

    act(() =>
      server.latest.serverEmit("room:history:cleared", { roomSlug: "general" }),
    );
    await waitFor(() => expect(saved()).toBe("null"));
    const newCursor = "abcdefab-1234-1234-1234-123456789abc:1";
    act(() =>
      server.latest.serverEmit(
        "message:new",
        message({ text: "After clearing", activityCursor: newCursor }),
      ),
    );
    await waitFor(() => expect(saved()).toBe(JSON.stringify(newCursor)));
  });
});

describe("typing indicators", () => {
  it.each(["room", "private"])(
    "clears the sender immediately when a %s message arrives during the stop grace period",
    async (audience) => {
      const { user, server } = await enterWithPeople();
      if (audience === "private")
        await user.click(people().getByRole("button", { name: "Message Bob" }));
      const target =
        audience === "room" ? { roomSlug: "general" } : { toGuestId: ME };
      act(() => {
        server.latest.serverEmit("chat:typing", {
          guestId: "carol",
          nickname: "Carol",
          roomSlug: "general",
          active: true,
        });
        server.latest.serverEmit("chat:typing", {
          guestId: bob.guestId,
          nickname: "Bob",
          ...target,
          active: true,
        });
        server.latest.serverEmit("chat:typing", {
          guestId: bob.guestId,
          nickname: "Bob",
          ...target,
          active: false,
        });
      });
      expect(
        screen.getByRole("status", { name: "Typing activity" }),
      ).toHaveTextContent(
        audience === "room" ? "Carol and Bob are typing" : "Bob is typing",
      );
      const text = "Just finished writing";
      act(() => {
        server.latest.serverEmit(
          audience === "room" ? "message:new" : "dm:new",
          audience === "room"
            ? message({ guestId: bob.guestId, nickname: "Bob", text })
            : dm({ text }),
        );
      });
      if (audience === "room")
        expect(
          screen.getByRole("status", { name: "Typing activity" }),
        ).toHaveTextContent(/^Carol is typing$/);
      else
        expect(
          screen.queryByRole("status", { name: "Typing activity" }),
        ).not.toBeInTheDocument();
      expect(
        within(
          screen.getByRole("log", {
            name: audience === "room" ? "General" : "Private chat with Bob",
          }),
        ).getByText(text),
      ).toBeVisible();
    },
  );

  it("prioritizes private writers and ignores other rooms and recipients", async () => {
    const { server } = await enterWithPeople();
    act(() => {
      for (const notice of [
        { guestId: "carol", nickname: "Carol", roomSlug: "general" },
        { guestId: "bob", nickname: "Bob", toGuestId: ME },
        { guestId: "elsewhere", nickname: "Elsewhere", roomSlug: "music" },
        { guestId: "secret", nickname: "Secret", toGuestId: "someone-else" },
      ])
        server.latest.serverEmit("chat:typing", { active: true, ...notice });
    });
    expect(
      screen.getByRole("status", { name: "Typing activity" }),
    ).toHaveTextContent(/^Bob and Carol are typing$/);
  });

  it("keeps private writers named and counts room writers above three people", async () => {
    const { server } = await enterWithPeople();
    act(() => {
      for (let index = 0; index < 19; index += 1)
        server.latest.serverEmit("chat:typing", {
          guestId: `writer-${index}`,
          nickname: `Writer ${index}`,
          active: true,
          ...(index < 7 ? { toGuestId: ME } : { roomSlug: "general" }),
        });
    });
    expect(
      screen.getByRole("status", { name: "Typing activity" }),
    ).toHaveTextContent(
      "Writer 0, Writer 1, Writer 2, Writer 3, Writer 4, Writer 5, Writer 6, and 12 others are typing",
    );
  });

  it.each([
    { direct: 0, room: 3, expected: "Alice, Bob, and Carol are typing" },
    { direct: 0, room: 4, expected: "4 people are typing" },
    { direct: 1, room: 3, expected: "Alice and 3 others are typing" },
    {
      direct: 3,
      room: 1,
      expected: "Alice, Bob, Carol, and 1 other are typing",
    },
    { direct: 4, room: 0, expected: "Alice, Bob, Carol, and Dan are typing" },
  ])(
    "uses natural wording for $direct private and $room room writers",
    async ({ direct, room, expected }) => {
      const { server } = await enterWithPeople();
      act(() => {
        ["Alice", "Bob", "Carol", "Dan"]
          .slice(0, direct + room)
          .forEach((nickname, index) => {
            server.latest.serverEmit("chat:typing", {
              guestId: `writer-${index}`,
              nickname,
              active: true,
              ...(index < direct ? { toGuestId: ME } : { roomSlug: "general" }),
            });
          });
      });
      expect(
        screen.getByRole("status", { name: "Typing activity" }).textContent,
      ).toBe(expected);
    },
  );

  it("hides room writers in a private chat and restores them on returning", async () => {
    const { user, server } = await enterWithPeople();
    act(() => {
      server.latest.serverEmit("chat:typing", {
        guestId: "carol",
        nickname: "Carol",
        active: true,
        roomSlug: "general",
      });
      server.latest.serverEmit("chat:typing", {
        guestId: bob.guestId,
        nickname: "Bob",
        active: true,
        toGuestId: ME,
      });
    });
    await user.click(people().getByRole("button", { name: "Message Bob" }));
    expect(
      screen.getByRole("status", { name: "Typing activity" }),
    ).toHaveTextContent(/^Bob is typing$/);
    await user.click(screen.getByRole("button", { name: "Back to room" }));
    expect(
      screen.getByRole("status", { name: "Typing activity" }),
    ).toHaveTextContent(/^Bob and Carol are typing$/);
    act(() => {
      server.latest.serverEmit("chat:typing", {
        guestId: bob.guestId,
        nickname: "Bob",
        active: false,
        toGuestId: ME,
      });
    });
    await waitFor(
      () =>
        expect(
          screen.getByRole("status", { name: "Typing activity" }),
        ).toHaveTextContent(/^Carol is typing$/),
      { timeout: 2000 },
    );
  });

  it("keeps room writers visible while writing privately and reports activity to the correct audience", async () => {
    const { user, server } = await enterWithPeople();
    const box = await screen.findByRole("textbox", { name: "Message" });
    await user.click(box);
    await user.type(box, "Hello");
    expect(server.latest.emitted).toContainEqual({
      event: "chat:typing",
      payload: { active: true },
    });
    await user.click(people().getByRole("button", { name: "Message Bob" }));
    const privateBox = await screen.findByRole("textbox", {
      name: "Message to Bob",
    });
    await user.click(privateBox);
    await user.type(privateBox, "Private draft");
    expect(
      server.latest.emitted
        .filter((entry) => entry.event === "chat:typing")
        .at(-1),
    ).toEqual({
      event: "chat:typing",
      payload: { active: true, toGuestId: bob.guestId },
    });
    await user.click(screen.getByRole("button", { name: /^Send$/ }));
    expect(
      server.latest.emitted
        .filter((entry) => entry.event === "chat:typing")
        .at(-1),
    ).toEqual({
      event: "chat:typing",
      payload: { active: false },
    });
  });

  it("shows only the current private partner's typing activity", async () => {
    const { user, server } = await enterWithPeople();
    act(() => {
      for (const writer of [
        { guestId: bob.guestId, nickname: "Bob" },
        { guestId: "carol", nickname: "Carol" },
      ]) {
        server.latest.serverEmit("chat:typing", {
          ...writer,
          active: true,
          toGuestId: ME,
        });
      }
    });
    await user.click(people().getByRole("button", { name: "Message Bob" }));
    expect(
      screen.getByRole("status", { name: "Typing activity" }),
    ).toHaveTextContent(/^Bob is typing$/);
  });
});

describe("lobby", () => {
  it("keeps the decorative website background when entering and leaving a room", async () => {
    const originalFetch = globalThis.fetch;
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
      String(input).endsWith("/auth/providers")
        ? Promise.resolve(new Response(JSON.stringify({ providers: [] })))
        : originalFetch(input, init),
    );
    const { user } = setup();
    await screen.findByRole("region", { name: "Explore rooms" });
    const background = document.querySelector(".site-background");

    expect(
      screen.getByRole("heading", { level: 1, name: "Winkly" }),
    ).toHaveTextContent("Winkly");
    expect(background).toHaveAttribute("aria-hidden", "true");
    expect(background).toBeEmptyDOMElement();
    expect(screen.queryByRole("region", { name: "Winkly" })).toBeNull();
    expect(screen.getByRole("contentinfo")).toContainElement(
      screen.getByRole("navigation", { name: "Terms and privacy" }),
    );

    await joinRoom(user);
    await screen.findByRole("log", { name: "General" });
    expect(background).toBeInTheDocument();

    await leaveRoom(user);
    await screen.findByRole("region", { name: "Explore rooms" });
    expect(background).toBeInTheDocument();
  });

  it("lists the public rooms from the chat server", async () => {
    setup();

    expect(screen.getByRole("status")).toHaveTextContent("Loading rooms");
    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("region", { name: "Explore rooms" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Join / })).toBeNull();
    expect(
      await screen.findByRole("button", { name: /^Join General/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("status")).toBeNull();
    expect(
      screen.getByRole("button", { name: /^Join Music/ }),
    ).toHaveAccessibleName(expect.stringContaining("Up to 30 people"));
    expect(
      screen.getByRole("button", { name: /^Join General/ }),
    ).toHaveAttribute("title", "Open chat");
  });

  it("shows each room's name and description in the language of the page", async () => {
    const { default: i18n } = await import("./i18n");
    const translated = {
      ...ROOMS[0],
      translations: {
        da: { name: "Generelt", description: "Åben chat" },
        // No German description: English shows in its place.
        de: { name: "Allgemein" },
      },
    };
    stubRooms(async () => ({
      ok: true,
      json: async () => [translated, ROOMS[1]],
    }));

    try {
      setup();
      expect(
        await screen.findByRole("button", { name: /^Join General/ }),
      ).toBeInTheDocument();

      await act(() => i18n.changeLanguage("da"));

      expect(
        screen.getByRole("button", { name: /^Deltag i Generelt/ }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /^Deltag i Generelt/ }),
      ).toHaveAttribute("title", "Åben chat");
      expect(
        screen.getByRole("button", { name: /^Deltag i Generelt/ }),
      ).toBeInTheDocument();
      // A room with nothing written in Danish keeps its English name.
      expect(
        screen.getByRole("button", { name: /^Deltag i Music/ }),
      ).toBeInTheDocument();

      await act(() => i18n.changeLanguage("de"));

      expect(
        screen.getByRole("button", { name: /^Allgemein beitreten/ }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /^Allgemein beitreten/ }),
      ).toHaveAttribute("title", "Open chat");
    } finally {
      await act(() => i18n.changeLanguage("en"));
    }
  });

  it("separates location rooms after the regular rooms in CMS order", async () => {
    stubRooms(async () => ({
      ok: true,
      json: async () => [
        {
          id: 1,
          slug: "men-fyn",
          name: "Fyn",
          category: "men",
          isRegion: true,
          displayOrder: 2,
        },
        {
          id: 2,
          slug: "men-all",
          name: "All ages",
          category: "men",
          displayOrder: 1,
        },
        {
          id: 3,
          slug: "men-sjaelland",
          name: "Sjælland",
          category: "men",
          isRegion: true,
          displayOrder: 1,
        },
      ],
    }));
    setup();

    const section = await screen.findByRole("region", { name: "Men" });
    const toolbar = within(section).getByRole("toolbar");
    expect(
      within(toolbar)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual([
      expect.stringContaining("All ages"),
      expect.stringContaining("Sjælland"),
      expect.stringContaining("Fyn"),
    ]);
    const divider = toolbar.querySelector("hr");
    expect(divider).not.toBeNull();
    expect(divider?.previousElementSibling).toHaveTextContent("All ages");
    expect(divider?.nextElementSibling).toHaveTextContent("Sjælland");
  });

  it("shows no capacity for a room without a limit", async () => {
    setup();

    const lounge = await screen.findByRole("button", { name: /^Join Lounge/ });

    expect(lounge).not.toHaveAccessibleName(expect.stringMatching(/Up to/));
    expect(lounge).not.toHaveAccessibleName(
      expect.stringMatching(/null|undefined|NaN/),
    );
    // The other rooms still show theirs.
    expect(screen.getAllByRole("button", { name: /Up to/ })).toHaveLength(2);
  });

  it("shows how many are in each room, when the server tells", async () => {
    setup();

    const card = async (name: string) =>
      screen.findByRole("button", {
        name: (label) => label.startsWith(`Join ${name}`),
      });

    expect(await card("General")).toHaveAccessibleName(
      expect.stringContaining("3 people here now"),
    );
    expect(await card("Music")).toHaveAccessibleName(
      expect.stringContaining("Nobody here now"),
    );
    // An older chat server sends no count.
    expect(await card("Lounge")).toHaveAccessibleName(
      expect.stringContaining("Count unavailable"),
    );
  });

  describe("refreshing the numbers", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("makes one initial request and does not refetch just because the window gains focus", async () => {
      const fetchMock = stubRooms();
      setup();
      await screen.findByRole("button", { name: /^Join General/ });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await act(async () => {
        window.dispatchEvent(new Event("focus"));
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("coalesces changes during an in-flight request and fetches the latest snapshot afterward", async () => {
      const fetchMock = stubRooms();
      const { server } = setup();
      await screen.findByRole("button", { name: /^Join General/ });
      let finish: (response: unknown) => void = () => {};
      fetchMock.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => [{ ...ROOMS[0], memberCount: 11 }],
      });
      act(() => {
        server.lobby.serverEmit("rooms:changed", { kind: "presence" });
        server.lobby.serverEmit("rooms:changed", { kind: "presence" });
        server.lobby.serverEmit("rooms:changed", { kind: "metadata" });
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(
        screen.getByRole("button", { name: /^Join General3 people here now/ }),
      ).toBeVisible();
      await act(async () =>
        finish({
          ok: true,
          json: async () => [{ ...ROOMS[0], memberCount: 8 }],
        }),
      );
      expect(
        await screen.findByRole("button", {
          name: /^Join General11 people here now/,
        }),
      ).toBeVisible();
      expect(
        screen.queryByRole("button", {
          name: /^Join General8 people here now/,
        }),
      ).not.toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it("still fetches a queued change when the in-flight request fails", async () => {
      const fetchMock = stubRooms();
      const { server } = setup();
      await screen.findByRole("button", { name: /^Join General/ });
      let fail: (error: Error) => void = () => {};
      fetchMock.mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            fail = reject;
          }),
      );
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => [{ ...ROOMS[0], memberCount: 12 }],
      });
      act(() => {
        server.lobby.serverEmit("rooms:changed", { kind: "presence" });
        server.lobby.serverEmit("rooms:changed", { kind: "metadata" });
      });
      await act(async () => fail(new Error("Temporary failure")));
      expect(
        await screen.findByRole("button", {
          name: /^Join General12 people here now/,
        }),
      ).toBeVisible();
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it("aborts an unfinished room request when its owner unmounts", async () => {
      stubRooms(() => new Promise(() => {}));
      const originalFetch = globalThis.fetch;
      let signal: AbortSignal | null | undefined;
      vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).endsWith("/rooms")) signal = init?.signal;
        return originalFetch(input, init);
      });
      const { unmount } = setup();
      await waitFor(() => expect(signal).toBeDefined());
      expect(signal!.aborted).toBe(false);
      unmount();
      expect(signal!.aborted).toBe(true);
    });

    it("refreshes the numbers when the server reports a change, without polling", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const fetchMock = stubRooms();
      const { server } = setup();
      await screen.findByRole("button", { name: /^Join General/ });

      const requests = fetchMock.mock.calls.length;
      await act(() => vi.advanceTimersByTimeAsync(30_000));
      expect(fetchMock).toHaveBeenCalledTimes(requests);

      fetchMock.mockImplementation(
        async () =>
          ({
            ok: true,
            json: async () => [{ ...ROOMS[0], memberCount: 7 }],
          }) as never,
      );
      act(() => server.lobby.serverEmit("rooms:changed", { kind: "presence" }));

      expect(
        await screen.findByRole("button", {
          name: /^Join General7 people here now/,
        }),
      ).toBeInTheDocument();
    });

    it("keeps the rooms it has when a refresh fails", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const fetchMock = stubRooms();
      const { server } = setup();
      await screen.findByRole("button", { name: /^Join General/ });

      fetchMock.mockImplementation(async () => ({ ok: false, status: 503 }));
      act(() => server.lobby.serverEmit("rooms:changed", { kind: "presence" }));

      expect(
        screen.getByRole("button", { name: /^Join General/ }),
      ).toBeVisible();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("recovers the room snapshot on reconnect and closes the subscription on unmount", async () => {
      const fetchMock = stubRooms();
      const { server, unmount } = setup();
      await screen.findByRole("button", { name: /^Join General/ });
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => [{ ...ROOMS[0], memberCount: 9 }],
      });
      act(() => server.lobby.serverEmit("connect"));
      expect(
        await screen.findByRole("button", {
          name: /^Join General9 people here now/,
        }),
      ).toBeVisible();
      unmount();
      expect(server.lobby.disconnected).toBe(true);
    });

    it("ignores occupancy changes while chatting but refreshes changed room metadata", async () => {
      const fetchMock = stubRooms();
      const originalFetch = globalThis.fetch;
      vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
        String(input).endsWith("/auth/providers")
          ? Promise.resolve(new Response(JSON.stringify({ providers: [] })))
          : originalFetch(input, init),
      );
      const { server, user } = setup();
      await joinRoom(user);
      await screen.findByRole("log", { name: "General" });
      const requests = fetchMock.mock.calls.length;
      act(() => server.lobby.serverEmit("rooms:changed", { kind: "presence" }));
      expect(fetchMock).toHaveBeenCalledTimes(requests);
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () =>
          ROOMS.map((room) => ({
            ...room,
            name: room.slug === "music" ? "Live Music" : room.name,
          })),
      });
      act(() => server.lobby.serverEmit("rooms:changed", { kind: "metadata" }));
      await waitFor(() =>
        expect(fetchMock).toHaveBeenCalledTimes(requests + 1),
      );
      await leaveRoom(user);
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: /^Join Live Music/ }),
        ).toBeVisible(),
      );
    });
  });

  it("keeps leaving the room in the room actions menu", async () => {
    const { user, server } = setup();
    await joinRoom(user);
    await screen.findByRole("log", { name: "General" });
    expect(
      screen.queryByRole("button", { name: "Leave room" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Leave room" }),
    ).not.toBeInTheDocument();
    await leaveRoom(user);
    expect(
      await screen.findByRole("region", { name: "Explore rooms" }),
    ).toBeInTheDocument();
    expect(server.latest.emittedEvents("room:leave")).toHaveLength(1);
  });

  it("can leave with only one room while reconnecting", async () => {
    stubRooms(async () => ({ ok: true, json: async () => [ROOMS[0]] }));
    const { user, server } = setup(makeFakeServer(), [60_000]);
    await joinRoom(user);
    await screen.findByRole("log", { name: "General" });
    act(() => server.latest.serverEmit("disconnect", "transport close"));
    await leaveRoom(user);
    expect(
      await screen.findByRole("region", { name: "Explore rooms" }),
    ).toBeInTheDocument();
  });

  it("fetches the numbers again when back in the lobby from a room", async () => {
    const { user } = setup();
    await joinRoom(user);
    await screen.findByRole("log", { name: "General" });
    const fetchMock = stubRooms(async () => ({
      ok: true,
      json: async () => [{ ...ROOMS[0], memberCount: 5 }],
    }));

    await leaveRoom(user);

    expect(
      await screen.findByRole("button", {
        name: /^Join General5 people here now/,
      }),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows an error and lets the user retry when rooms fail to load", async () => {
    const fetchMock = stubRooms(async () => ({ ok: false, status: 503 }));
    const { user } = setup();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load the rooms.",
    );

    fetchMock.mockImplementation(
      async () => ({ ok: true, json: async () => ROOMS }) as never,
    );
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("button", { name: /^Join General/ }),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shows an empty state when there are no rooms", async () => {
    stubRooms(async () => ({ ok: true, json: async () => [] }));
    setup();

    expect(
      await screen.findByText("No rooms are available yet."),
    ).toBeInTheDocument();
  });
});

describe("joining a room", () => {
  it("asks for a nickname, connects with it, then joins the chosen room", async () => {
    const { user, server } = setup();

    await joinRoom(user, "General", "  Alice  ");

    expect(
      await screen.findByRole("button", { name: "Account menu: Alice" }),
    ).toBeInTheDocument();
    expect(server.createSocket).toHaveBeenCalledWith(
      "Alice",
      undefined,
      undefined,
      undefined,
      undefined,
      anyPicture,
    );
    expect(server.latest.emittedEvents("room:join")).toEqual([
      { slug: "general", includeActivity: true },
    ]);
    expect(
      screen.getByText("General", { selector: ".room-header-title" }),
    ).toBeInTheDocument();
  });

  it("lists the guest as a member right after joining", async () => {
    const { user } = setup();

    await joinRoom(user);

    // The server sends presence before it acknowledges the join, so it must not be dropped.
    await user.click(screen.getByRole("button", { name: "Show room members" }));
    const panel = within(
      screen.getByRole("complementary", { name: "People in this room" }),
    );
    expect(panel.getByRole("button", { name: "Profile: Alice" })).toBeVisible();
    await user.click(panel.getByRole("button", { name: "Filters" }));
    expect(screen.getByText("In this room (1 of 100)")).toBeVisible();
  });

  it("shows only the number in a room without a limit", async () => {
    const { user } = setup();

    await joinRoom(user, "Lounge");

    await user.click(screen.getByRole("button", { name: "Show room members" }));
    await user.click(screen.getByRole("button", { name: "Filters" }));
    expect(screen.getByText("In this room (1)")).toBeVisible();
  });

  it("rejects an invalid nickname locally without connecting", async () => {
    const { user, server } = setup();

    await joinRoom(user, "General", "<b>");

    expect(screen.getByLabelText("Nickname")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(server.createSocket).not.toHaveBeenCalled();
  });

  it("keeps the dialog open and explains a server-side rejection", async () => {
    const { user, server } = setup(
      makeFakeServer({ handshakeError: "banned" }),
    );

    await joinRoom(user);

    expect(
      await within(screen.getByRole("dialog")).findByRole("alert"),
    ).toHaveTextContent("You are banned from this chat.");
    expect(server.latest.emittedEvents("room:join")).toEqual([]);
  });

  it("reports an unreachable server as a connection problem", async () => {
    const { user } = setup(
      makeFakeServer({ handshakeError: "websocket error" }),
    );

    await joinRoom(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not reach the chat server.",
    );
  });

  it("explains when too many connections come from the same network", async () => {
    const { user } = setup(
      makeFakeServer({ handshakeError: "too_many_connections" }),
    );

    await joinRoom(user);

    expect(
      await within(screen.getByRole("dialog")).findByRole("alert"),
    ).toHaveTextContent("Too many connections from your network.");
  });

  it("lets the user cancel the nickname dialog", async () => {
    const { user, server } = setup();

    await user.click(
      await screen.findByRole("button", { name: /^Join General/ }),
    );
    await user.click(screen.getByRole("button", { name: "Close" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(server.createSocket).not.toHaveBeenCalled();
  });

  it("returns to the lobby with an explanation when the room is full", async () => {
    const server = makeFakeServer();
    server.acks["room:join"] = () => ({ ok: false, error: "room_full" });
    const { user } = setup(server);

    await joinRoom(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This room is full.",
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Explore rooms" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close message" }));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("room queues", () => {
  it.each(["close button", "outside click"])(
    "shows a live queue position from the lobby and cancels with the %s",
    async (dismissal) => {
      const server = makeFakeServer();
      server.acks["room:join"] = () => ({ ok: false, error: "room_full" });
      server.acks["room:queue:join"] = () => ({
        ok: true,
        queued: true,
        position: 3,
      });
      const { user } = setup(server);
      await joinRoom(user);

      const dialog = await screen.findByRole("dialog", {
        name: "Queue for General",
      });
      expect(within(dialog).getByRole("status")).toHaveTextContent(
        "Position 3",
      );
      expect(screen.queryByRole("log")).not.toBeInTheDocument();
      act(() =>
        server.latest.serverEmit("room:queue", {
          roomSlug: "general",
          position: 2,
        }),
      );
      expect(within(dialog).getByRole("status")).toHaveTextContent(
        "Position 2",
      );
      expect(
        within(dialog).queryByRole("button", { name: "Leave queue" }),
      ).not.toBeInTheDocument();
      if (dismissal === "outside click") {
        await user.click(dialog);
      } else {
        await user.click(within(dialog).getByRole("button", { name: "Close" }));
      }
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
      expect(server.latest.emittedEvents("room:queue:leave")).toHaveLength(1);
      expect(
        screen.getByRole("region", { name: "Explore rooms" }),
      ).toBeInTheDocument();
      act(() =>
        server.latest.serverEmit("room:queue", {
          roomSlug: "general",
          position: 1,
        }),
      );
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    },
  );

  async function queueSwitch() {
    const result = setup();
    await joinRoom(result.user);
    await screen.findByRole("log", { name: "General" });
    result.server.latest.acks["room:join"] = () => ({
      ok: false,
      error: "room_full",
    });
    result.server.latest.acks["room:queue:join"] = () => ({
      ok: true,
      queued: true,
      position: 2,
    });
    await browseRooms(result.user);
    await result.user.click(
      await screen.findByRole("button", { name: /^Join Music/ }),
    );
    await screen.findByRole("dialog", { name: "Queue for Music" });
    return result;
  }

  it("keeps the current room and incoming messages while waiting, and Escape cancels", async () => {
    const { user, server } = await queueSwitch();
    expect(window.location.pathname).toBe("/rooms/general");
    act(() =>
      server.latest.serverEmit(
        "message:new",
        message({ text: "Still in General" }),
      ),
    );
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("log", { name: "General" })).toHaveTextContent(
      "Still in General",
    );
    expect(window.location.pathname).toBe("/rooms/general");
    expect(server.latest.emittedEvents("room:leave")).toEqual([]);
    expect(server.latest.emittedEvents("room:queue:leave")).toHaveLength(1);
  });

  it("automatically enters the queued room with its history, presence, and live messages", async () => {
    const { user, server } = await queueSwitch();
    act(() => {
      server.latest.serverEmit("room:joining", { roomSlug: "music" });
      server.latest.serverEmit("room:presence", {
        roomSlug: "music",
        members: [{ guestId: "guest-me", nickname: "Alice" }],
      });
      server.latest.serverEmit(
        "message:new",
        message({ roomSlug: "music", text: "Live in Music" }),
      );
      server.latest.serverEmit("room:joined", {
        roomSlug: "music",
        history: [message({ roomSlug: "music", text: "Earlier in Music" })],
      });
    });
    const log = await screen.findByRole("log", { name: "Music" });
    expect(log).toHaveTextContent("Earlier in Music");
    expect(log).toHaveTextContent("Live in Music");
    expect(window.location.pathname).toBe("/rooms/music");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show room members" }));
    await user.click(screen.getByRole("button", { name: "Filters" }));
    expect(screen.getByText("In this room (1 of 30)")).toBeVisible();
  });

  it("closes the queue and preserves the current room if admission fails", async () => {
    const { server } = await queueSwitch();
    act(() =>
      server.latest.serverEmit("room:queue:error", {
        roomSlug: "music",
        error: "nickname_taken",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("log", { name: "General" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("nickname");
  });
});

describe("inside a room", () => {
  async function enterRoom() {
    const result = setup();
    await joinRoom(result.user);
    await screen.findByRole("log", { name: "General" });
    return result;
  }

  it("uses the site header for sidebar navigation instead of a room back button", async () => {
    await enterRoom();
    expect(screen.getByRole("button", { name: "Hide sidebar" })).toBeVisible();
    expect(
      document.querySelector('button[aria-label="Back to chats"]'),
    ).toBeNull();
  });

  it("fades home even when the previous transition is interrupted", async () => {
    const previous = MotionGlobalConfig.skipAnimations;
    MotionGlobalConfig.skipAnimations = false;
    try {
      const { user } = await enterRoom();
      await user.click(screen.getByRole("link", { name: "Winkly home" }));
      await user.click(
        await screen.findByRole("button", { name: /^Open General/ }),
      );
      await user.click(screen.getByRole("link", { name: "Winkly home" }));

      const views = [
        ...document.querySelectorAll<HTMLElement>(".show-chat.sticky"),
      ];
      const incoming = views.find(
        (view) => view.getAttribute("aria-hidden") !== "true",
      );
      expect(incoming).toBeDefined();
      expect(incoming?.style.transform).not.toContain("translateX");
      const outgoing = document.querySelector<HTMLElement>("[data-chat-view]");
      await waitFor(
        () => {
          expect(Number(outgoing?.style.opacity)).toBeLessThan(1);
          expect(outgoing?.style.transform).not.toContain("translateX");
        },
        { timeout: 3000 },
      );
    } finally {
      MotionGlobalConfig.skipAnimations = previous;
    }
  });

  it("crossfades into the current room", async () => {
    const previous = MotionGlobalConfig.skipAnimations;
    try {
      MotionGlobalConfig.skipAnimations = true;
      const { user } = await enterRoom();
      await user.click(screen.getByRole("link", { name: "Winkly home" }));
      const button = await screen.findByRole("button", {
        name: /^Open General/,
      });
      await waitFor(() =>
        expect(document.querySelector("[data-chat-view]")).toHaveStyle({
          opacity: "0",
        }),
      );
      MotionGlobalConfig.skipAnimations = false;
      fireEvent.click(button);
      const incoming = document.querySelector<HTMLElement>("[data-chat-view]");
      const outgoing = document.querySelector<HTMLElement>(
        '[data-main-view][aria-hidden="true"]',
      );
      expect(incoming?.style.transform).not.toContain("translateX");
      expect(outgoing?.style.transform).not.toContain("translateX");
      await waitFor(
        () => {
          expect(outgoing).not.toBeInTheDocument();
          expect(Number(incoming?.style.opacity)).toBeGreaterThan(0);
        },
        { timeout: 5000 },
      );
    } finally {
      MotionGlobalConfig.skipAnimations = previous;
    }
  }, 10_000);

  it("shows everyone in the room, the guest included and marked", async () => {
    const { user, server } = await enterRoom();

    act(() =>
      server.latest.serverEmit("room:presence", {
        roomSlug: "general",
        members: [
          { guestId: "guest-me", nickname: "Alice" },
          { guestId: "guest-bob", nickname: "Bob" },
        ],
      }),
    );

    await user.click(screen.getByRole("button", { name: "Show room members" }));
    const panel = within(
      screen.getByRole("complementary", { name: "People in this room" }),
    );
    expect(panel.getByRole("button", { name: "Message Bob" })).toBeVisible();
    expect(panel.getByRole("button", { name: "Profile: Alice" })).toBeVisible();
    await user.click(panel.getByRole("button", { name: "Filters" }));
    expect(screen.getByText("In this room (2 of 100)")).toBeVisible();
  });

  it("ignores presence and messages that belong to another room", async () => {
    const { server } = await enterRoom();

    act(() => {
      server.latest.serverEmit("room:presence", {
        roomSlug: "music",
        members: [{ guestId: "x", nickname: "Elsewhere" }],
      });
      server.latest.serverEmit(
        "message:new",
        message({ roomSlug: "music", text: "wrong room" }),
      );
    });

    expect(screen.queryByText("Elsewhere")).not.toBeInTheDocument();
    expect(screen.queryByText("wrong room")).not.toBeInTheDocument();
  });

  it("shows incoming messages in order", async () => {
    const { server } = await enterRoom();

    act(() => {
      server.latest.serverEmit("message:new", message({ text: "first" }));
      server.latest.serverEmit("message:new", message({ text: "second" }));
    });

    const log = screen.getByRole("log");
    expect(
      within(log)
        .getAllByText(/^(first|second)$/)
        .map((node) => node.textContent),
    ).toEqual(["first", "second"]);
  });

  it("renders message text literally instead of as HTML", async () => {
    const { server } = await enterRoom();

    act(() =>
      server.latest.serverEmit(
        "message:new",
        message({ text: '<img src=x onerror="alert(1)">' }),
      ),
    );

    expect(
      screen.getByText('<img src=x onerror="alert(1)">'),
    ).toBeInTheDocument();
    expect(document.querySelector("img[src='x']")).toBeNull();
  });

  it("sends a trimmed message and clears the input", async () => {
    const { user, server } = await enterRoom();

    await user.type(screen.getByLabelText("Message"), "  hi all  ");
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() =>
      expect(screen.getByLabelText("Message")).toHaveDraft(""),
    );
    expect(server.latest.emittedEvents("message:send")).toEqual([
      { text: "hi all" },
    ]);
  });

  it("does not send an empty message", async () => {
    const { user, server } = await enterRoom();

    await user.type(screen.getByLabelText("Message"), "   ");
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(server.latest.emittedEvents("message:send")).toEqual([]);
  });

  describe("the message box", () => {
    it("sends on Enter, and starts a new line on Shift+Enter", async () => {
      const { user, server } = await enterRoom();
      const box = screen.getByLabelText("Message");

      await user.type(box, "first{Shift>}{Enter}{/Shift}second");
      expect(box).toHaveDraft("first\nsecond");
      expect(server.latest.emittedEvents("message:send")).toEqual([]);

      await user.keyboard("{Enter}");

      await waitFor(() =>
        expect(server.latest.emittedEvents("message:send")).toEqual([
          { text: "first\nsecond" },
        ]),
      );
    });

    it("holds at most 500 characters", async () => {
      await enterRoom();
      const box = screen.getByLabelText("Message");

      fillBox(box, "x".repeat(500));
      fillBox(box, "y");

      expect(box.textContent).toBe("x".repeat(500));
    });

    it("shows the lines of a message", async () => {
      const { server } = await enterRoom();

      act(() =>
        server.latest.serverEmit("message:new", message({ text: "one\ntwo" })),
      );

      expect(
        within(screen.getByRole("log")).getByText("one two").textContent,
      ).toBe("one\ntwo");
    });
  });

  it("keeps the draft and explains why when a message is rejected", async () => {
    const { user, server } = await enterRoom();
    server.latest.acks["message:send"] = () => ({
      ok: false,
      error: "rate_limited",
    });

    await user.type(screen.getByLabelText("Message"), "too fast");
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You're sending messages too fast.",
    );
    expect(screen.getByLabelText("Message")).toHaveDraft("too fast");
  });

  it("tells the guest how long to wait when a message is refused", async () => {
    const { user, server } = await enterRoom();
    server.latest.acks["message:send"] = () => ({
      ok: false,
      error: "rate_limited",
      retryAfterMs: 6_200,
    });

    await user.type(screen.getByLabelText("Message"), "too fast");
    await user.click(screen.getByRole("button", { name: "Send" }));

    // Rounded up, so the guest is never told to try again too early.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You can send again in 7 s.",
    );
    expect(screen.getByLabelText("Message")).toHaveDraft("too fast");
  });

  it("counts the wait down, and takes the message away when it is over", async () => {
    const { user, server } = await enterRoom();
    server.latest.acks["message:send"] = () => ({
      ok: false,
      error: "rate_limited",
      retryAfterMs: 2_000,
    });

    await user.type(screen.getByLabelText("Message"), "too fast");
    vi.useFakeTimers();
    try {
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
      });
      expect(screen.getByRole("alert")).toHaveTextContent(
        "You can send again in 2 s.",
      );
      await act(() => vi.advanceTimersByTimeAsync(1000));
      expect(screen.getByRole("alert")).toHaveTextContent(
        "You can send again in 1 s.",
      );
      await act(() => vi.advanceTimersByTimeAsync(1000));
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.getByLabelText("Message")).toHaveDraft("too fast");
    } finally {
      vi.useRealTimers();
    }
  });

  it("leaves the room and reuses the connection for the next room", async () => {
    const { user, server } = await enterRoom();

    await leaveRoom(user);
    expect(
      await screen.findByRole("region", { name: "Explore rooms" }),
    ).toBeInTheDocument();
    expect(server.latest.emittedEvents("room:leave")).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: /^Join Music/ }));

    expect(
      await screen.findByText("Music", { selector: ".room-header-title" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(server.createSocket).toHaveBeenCalledTimes(1);
    expect(server.latest.emittedEvents("room:join")).toEqual([
      { slug: "general", includeActivity: true },
      { slug: "music", includeActivity: true },
    ]);
  });

  it("names the room in the title of the page, and only the site in the lobby", async () => {
    const { user } = await enterRoom();

    await waitFor(() => expect(document.title).toBe("General \u2013 Winkly"));

    await leaveRoom(user);
    await screen.findByRole("region", { name: "Explore rooms" });
    expect(document.title).toBe("Winkly");

    await user.click(screen.getByRole("button", { name: /^Join Music/ }));
    await waitFor(() => expect(document.title).toBe("Music \u2013 Winkly"));
  });

  it("switches to another room from the rooms overview", async () => {
    const { user, server } = await enterRoom();

    await browseRooms(user);
    await user.click(
      await screen.findByRole("button", { name: /^Join Music/ }),
    );

    expect(
      await screen.findByText("Music", { selector: ".room-header-title" }),
    ).toBeInTheDocument();
    expect(server.latest.emittedEvents("room:join")).toEqual([
      { slug: "general", includeActivity: true },
      { slug: "music", includeActivity: true },
    ]);
    expect(server.latest.emittedEvents("room:leave")).toEqual([]);
  });

  it("transitions from the overview to a newly joined room", async () => {
    const originalTransition = Object.getOwnPropertyDescriptor(
      document,
      "startViewTransition",
    );
    const originalMatchMedia = Object.getOwnPropertyDescriptor(
      window,
      "matchMedia",
    );
    let captured:
      { outgoing: string; incoming: string; hidden: boolean } | undefined;
    const start = vi.fn((options: { update: () => void }) => {
      const outgoing = document.querySelector<HTMLElement>("[data-main-view]")!;
      const oldName = outgoing.style.viewTransitionName;
      options.update();
      const incoming = document.querySelector<HTMLElement>("[data-chat-view]")!;
      captured = {
        outgoing: oldName,
        incoming: incoming.style.viewTransitionName,
        hidden: incoming.hasAttribute("data-chat-switching"),
      };
      return {
        ready: Promise.resolve(),
        finished: Promise.resolve(),
        skipTransition: vi.fn(),
      };
    });
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: start,
    });
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: () => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    });
    try {
      const { user } = await enterRoom();
      await browseRooms(user);
      await user.click(
        await screen.findByRole("button", { name: /^Join Music/ }),
      );
      await screen.findByRole("log", { name: "Music" });
      expect(start).toHaveBeenCalledOnce();
      expect(captured).toEqual({
        outgoing: "room-entry",
        incoming: "room-entry",
        hidden: false,
      });
    } finally {
      if (originalTransition)
        Object.defineProperty(
          document,
          "startViewTransition",
          originalTransition,
        );
      else Reflect.deleteProperty(document, "startViewTransition");
      if (originalMatchMedia)
        Object.defineProperty(window, "matchMedia", originalMatchMedia);
      else Reflect.deleteProperty(window, "matchMedia");
    }
  });

  it.each(["room", "overview"])(
    "navigates to a sidebar room from the %s",
    async (source) => {
      localStorage.setItem(
        "chatter.roomHistory",
        JSON.stringify({
          rooms: [{ slug: "music", visitedAt: "2026-01-01T00:00:00.000Z" }],
          removed: [],
          favorites: [],
          muted: [],
        }),
      );
      const originalTransition = Object.getOwnPropertyDescriptor(
        document,
        "startViewTransition",
      );
      const originalMatchMedia = Object.getOwnPropertyDescriptor(
        window,
        "matchMedia",
      );
      let captured: { outgoing: string; incoming: string } | undefined;
      const start = vi.fn((options: { update: () => void }) => {
        const outgoing = document.querySelector<HTMLElement>(
          source === "overview" ? "[data-main-view]" : "[data-chat-view]",
        )!;
        const oldName = outgoing.style.viewTransitionName;
        options.update();
        const incoming =
          document.querySelector<HTMLElement>("[data-chat-view]")!;
        captured = {
          outgoing: oldName,
          incoming: incoming.style.viewTransitionName,
        };
        return {
          ready: Promise.resolve(),
          finished: Promise.resolve(),
          skipTransition: vi.fn(),
        };
      });
      Object.defineProperty(document, "startViewTransition", {
        configurable: true,
        value: start,
      });
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        value: () => ({
          matches: false,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        }),
      });
      try {
        const { user } = await enterRoom();
        if (source === "overview") await browseRooms(user);
        const sidebar = screen.getByRole("complementary", { name: "Chats" });
        await user.click(
          within(sidebar).getByRole("button", { name: /Music.*here/ }),
        );
        await screen.findByRole("log", { name: "Music" });
        expect(start).toHaveBeenCalledOnce();
        expect(captured).toEqual({
          outgoing: "room-entry",
          incoming: "room-entry",
        });
      } finally {
        if (originalTransition)
          Object.defineProperty(
            document,
            "startViewTransition",
            originalTransition,
          );
        else Reflect.deleteProperty(document, "startViewTransition");
        if (originalMatchMedia)
          Object.defineProperty(window, "matchMedia", originalMatchMedia);
        else Reflect.deleteProperty(window, "matchMedia");
      }
    },
  );

  it("keeps the room sidebar while navigating site pages and their breadcrumb", async () => {
    const { user, server } = await enterRoom();
    await browseRooms(user);
    const sidebar = screen.getByRole("complementary", { name: "Chats" });
    await user.click(
      await screen.findByRole("link", { name: "Privacy policy" }),
    );

    const breadcrumb = await screen.findByRole("navigation", {
      name: "You are here",
    });
    expect(breadcrumb).toHaveTextContent("Privacy policy");
    await waitFor(() =>
      expect(
        within(breadcrumb).getByRole("link", { name: "Winkly" }),
      ).toHaveFocus(),
    );
    expect(screen.getByRole("complementary", { name: "Chats" })).toBe(sidebar);
    screen.getByRole("link", { name: "How it is built" }).focus();
    await user.keyboard("{Enter}");
    expect(
      await screen.findByRole("navigation", { name: "You are here" }),
    ).toHaveTextContent("How Winkly is built");
    await waitFor(() =>
      expect(
        within(
          screen.getByRole("navigation", { name: "You are here" }),
        ).getByRole("link", { name: "Winkly" }),
      ).toHaveFocus(),
    );
    expect(screen.getByRole("complementary", { name: "Chats" })).toBe(sidebar);

    await user.click(
      within(
        screen.getByRole("navigation", { name: "You are here" }),
      ).getByRole("link", { name: "Winkly" }),
    );
    expect(
      await screen.findByRole("region", { name: "Explore rooms" }),
    ).toBeVisible();
    expect(screen.getByRole("complementary", { name: "Chats" })).toBe(sidebar);
    expect(server.latest.emittedEvents("room:leave")).toHaveLength(0);
  });

  it.each(["pointer", "keyboard"])(
    "returns from the rooms overview without leaving after %s opening",
    async (input) => {
      const { user, server } = await enterRoom();
      const sidebar = screen.getByRole("complementary", { name: "Chats" });
      const heading = within(sidebar).getByRole("heading", {
        name: "Chats",
      }).parentElement!;
      const toggle = within(heading).getByRole("button", { name: "Rooms" });
      if (input === "keyboard") {
        toggle.focus();
        await user.keyboard("{Enter}");
      } else {
        await user.click(toggle);
      }
      await screen.findByRole("button", { name: /^Join Music/ });
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: /^Open General/ }),
        ).toHaveFocus(),
      );
      await user.click(screen.getByRole("button", { name: /^Open General/ }));
      expect(await screen.findByRole("log", { name: "General" })).toBeVisible();
      expect(server.latest.emittedEvents("room:leave")).toHaveLength(0);
    },
  );

  it("tracks the top of the whole composer footer as it changes", async () => {
    const { user } = await enterRoom();
    const form = document.querySelector<HTMLFormElement>(
      "form[data-composer]",
    )!;
    const footer = form.parentElement!;
    vi.spyOn(form, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ y: 500, height: 40 }),
    );
    const footerBounds = vi.spyOn(footer, "getBoundingClientRect");
    footerBounds.mockReturnValue(DOMRect.fromRect({ y: 450, height: 90 }));
    fireEvent.scroll(window);
    expect(
      document.documentElement.style.getPropertyValue("--composer-surface-top"),
    ).toBe("450px");
    footerBounds.mockReturnValue(DOMRect.fromRect({ y: 400, height: 140 }));
    fireEvent.scroll(window);
    expect(
      document.documentElement.style.getPropertyValue("--composer-surface-top"),
    ).toBe("400px");
    await leaveRoom(user);
    await waitFor(() =>
      expect(
        document.documentElement.style.getPropertyValue(
          "--composer-surface-top",
        ),
      ).toBe(""),
    );
  });

  it("removes the outgoing room's header controls during a room transition", async () => {
    MotionGlobalConfig.skipAnimations = false;
    try {
      const { user } = await enterRoom();
      await browseRooms(user);
      await user.click(
        await screen.findByRole("button", { name: /^Join Music/ }),
      );
      expect(
        await screen.findByText("Music", { selector: ".room-header-title" }),
      ).toBeVisible();
      expect(
        document.querySelector('button[aria-controls="room-members-general"]'),
      ).toBeNull();
      expect(
        screen.getByRole("button", { name: "Show room members" }),
      ).toHaveAttribute("aria-controls", "room-members-music");
    } finally {
      MotionGlobalConfig.skipAnimations = true;
    }
  });

  it("counts the people in each room in the rooms overview", async () => {
    const { user } = await enterRoom();

    await browseRooms(user);

    expect(
      await screen.findByRole("button", { name: /^Join Music/ }),
    ).toHaveAccessibleName(
      expect.stringContaining("Nobody here now. Up to 30 people"),
    );
    expect(
      screen.getByRole("button", { name: /^Open General/ }),
    ).toHaveAccessibleName(
      expect.stringContaining("1 person here now. Up to 100 people"),
    );
  });

  it("collapses and expands the desktop sidebar from the header without resetting it", async () => {
    const { user } = await enterRoom();
    await screen.findByRole("log", { name: "General" });
    const toggle = screen.getByRole("button", { name: "Hide sidebar" });
    const sidebar = screen.getByRole("complementary", {
      name: "Chats",
    });
    const room = screen.getByRole("region", { name: "General" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAttribute("aria-controls", sidebar.id);

    toggle.focus();
    await user.keyboard("{Enter}");

    expect(toggle).toHaveAccessibleName("Show sidebar");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(room).toHaveAttribute("data-sidebar-open", "false");
    expect(sidebar).toBeInTheDocument();
    expect(sidebar).toHaveAttribute("inert");
    expect(sidebar).toHaveAttribute("aria-hidden", "true");
    expect(localStorage.getItem("chatter.sidebarOpen")).toBe("false");

    await user.keyboard("{Enter}");

    expect(toggle).toHaveAccessibleName("Hide sidebar");
    expect(room).toHaveAttribute("data-sidebar-open", "true");
    expect(localStorage.getItem("chatter.sidebarOpen")).toBe("true");
    expect(screen.getByRole("complementary")).toBe(sidebar);
    expect(sidebar).not.toHaveAttribute("inert");
  });

  it("updates chat snapshot coordinates when scrolling or resizing changes the visible history", async () => {
    await enterRoom();
    const column = screen.getByRole("region", {
      name: "General",
    }).firstElementChild;
    if (!(column instanceof HTMLElement))
      throw new Error("Missing chat column");
    const bounds = vi.spyOn(column, "getBoundingClientRect");
    bounds.mockReturnValue(
      DOMRect.fromRect({ x: 760, y: -2042, height: 3017 }),
    );
    fireEvent.scroll(window);
    expect(
      document.documentElement.style.getPropertyValue("--chat-new-top"),
    ).toBe("-2042px");
    bounds.mockReturnValue(
      DOMRect.fromRect({ x: 760, y: -1031, height: 2005 }),
    );
    fireEvent(window, new Event("resize"));
    expect(
      document.documentElement.style.getPropertyValue("--chat-new-top"),
    ).toBe("-1031px");
    expect(
      document.documentElement.style.getPropertyValue("--chat-new-left"),
    ).toBe("760px");
  });

  it("starts the middle column and sidebar slides on the same frame", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    const originalBounds = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        const room = this.closest<HTMLElement>('section[aria-label="General"]');
        if (room && this.matches("[data-chat-view]"))
          return DOMRect.fromRect({
            x: room.dataset.sidebarOpen === "true" ? 160 : 0,
          });
        if (room && this.id === "room-sidebar-general")
          return DOMRect.fromRect({
            x: room.dataset.sidebarOpen === "true" ? 0 : -320,
          });
        return originalBounds.call(this);
      },
    );
    const { user } = await enterRoom();
    await waitFor(() =>
      expect(document.querySelector('[role="dialog"]')).toBeNull(),
    );
    const room = screen.getByRole("region", { name: "General" });
    const middle = room.firstElementChild;
    const sidebar = screen.getByRole("complementary", {
      name: "Chats",
    });
    if (!(middle instanceof HTMLElement))
      throw new Error("Missing chat column");
    const animations: Animation[] = [];
    const elements = [middle, sidebar];
    const animate = elements.map((element) => {
      element.animate = vi.fn((keyframes, options) => {
        const animation = new Animation(
          new KeyframeEffect(element, keyframes, options),
        );
        vi.spyOn(animation, "play").mockImplementation(() => {});
        animations.push(animation);
        return animation;
      });
      return vi.mocked(element.animate);
    });
    fillBox(screen.getByRole("textbox", { name: "Message" }), "draft");
    await user.click(screen.getByRole("button", { name: "Hide sidebar" }));
    await waitFor(() => {
      expect(animations).toHaveLength(2);
      animations.forEach((animation) =>
        expect(animation.play).toHaveBeenCalledOnce(),
      );
    });
    expect(animations[0].startTime).toBe(animations[1].startTime);
    expect(animate[0]).toHaveBeenCalledWith(
      [{ transform: "translateX(160px)" }, { transform: "translateX(0)" }],
      expect.objectContaining({ duration: 200 }),
    );
    expect(animate[1]).toHaveBeenCalledWith(
      [{ transform: "translateX(320px)" }, { transform: "translateX(0)" }],
      expect.objectContaining({ duration: 200 }),
    );
  });

  it("starts the people panel slide with the center and chats sidebar", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: query === "(min-width: 701px) and (max-width: 950px)",
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    const { user } = await enterRoom();
    await waitFor(() =>
      expect(document.querySelector('[role="dialog"]')).toBeNull(),
    );
    const room = screen.getByRole("region", { name: "General" });
    const middle = room.querySelector<HTMLElement>("[data-chat-view]")!;
    const sidebar = room.querySelector<HTMLElement>("#room-sidebar-general")!;
    const members = room.querySelector<HTMLElement>("#room-members-general")!;
    const animations: Animation[] = [];
    for (const [index, element] of [middle, sidebar, members].entries()) {
      vi.spyOn(element, "getBoundingClientRect").mockImplementation(() =>
        DOMRect.fromRect({
          x: index === 0 ? (room.dataset.sidebarOpen === "true" ? 320 : 0) : 0,
          width: index === 2 ? 320 : 500,
        }),
      );
      element.animate = vi.fn((keyframes, options) => {
        const animation = new Animation(
          new KeyframeEffect(element, keyframes, options),
        );
        vi.spyOn(animation, "play").mockImplementation(() => {});
        animations.push(animation);
        return animation;
      });
    }
    await user.click(screen.getByRole("button", { name: "Show room members" }));
    await waitFor(() => {
      expect(animations).toHaveLength(3);
      animations.forEach((animation) =>
        expect(animation.play).toHaveBeenCalledOnce(),
      );
    });
    expect(animations.map((animation) => animation.startTime)).toEqual([
      animations[0].startTime,
      animations[0].startTime,
      animations[0].startTime,
    ]);
    expect(members.animate).toHaveBeenCalledWith(
      [{ transform: "translateX(320px)" }, { transform: "translateX(0px)" }],
      expect.objectContaining({ duration: 200 }),
    );
  });

  it.each([false, true])(
    "restores the saved sidebar state (%s)",
    async (open) => {
      localStorage.setItem("chatter.sidebarOpen", String(open));
      await enterRoom();
      await screen.findByRole("log", { name: "General" });
      expect(
        screen.getByRole("button", {
          name: open ? "Hide sidebar" : "Show sidebar",
        }),
      ).toHaveAttribute("aria-expanded", String(open));
      expect(screen.getByRole("region", { name: "General" })).toHaveAttribute(
        "data-sidebar-open",
        String(open),
      );
    },
  );

  it("shows unread messages on the sidebar toggle whether open or closed", async () => {
    const { user, server } = await enterWithPeople();
    await screen.findByRole("log", { name: "General" });
    const toggle = screen.getByRole("button", { name: "Hide sidebar" });
    await user.click(toggle);
    expect(toggle).toHaveAccessibleName("Show sidebar");
    expect(toggle.querySelector("span")).toBeNull();

    receive(server, dm());
    expect(toggle).toHaveAccessibleName("Show sidebar, 1 unread message");
    expect(within(toggle).getByText("1")).toHaveAttribute(
      "aria-hidden",
      "true",
    );

    receive(server, dm({ id: "second-unread" }));
    expect(toggle).toHaveAccessibleName("Show sidebar, 2 unread messages");
    expect(within(toggle).getByText("2")).toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAccessibleName("Hide sidebar, 2 unread messages");
    expect(within(toggle).getByText("2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Message Bob" }));
    await waitFor(() => expect(toggle).toHaveAccessibleName("Hide sidebar"));
    expect(toggle.querySelector("span")).toBeNull();

    await user.click(toggle);
    expect(toggle).toHaveAccessibleName("Show sidebar");
  });

  it("switches between the sidebar's all and people filters", async () => {
    const { user } = await enterRoom();
    const toolbar = within(
      screen.getByRole("toolbar", { name: "Filter chats" }),
    );
    const people = toolbar.getByRole("button", { name: "People" });
    const all = toolbar.getByRole("button", { name: "All" });
    expect(all).toHaveAttribute("aria-pressed", "true");
    await user.click(people);
    expect(people).toHaveAttribute("aria-pressed", "true");
    expect(
      within(screen.getByRole("list", { name: "People" })).queryAllByRole(
        "listitem",
      ),
    ).toHaveLength(0);
    await user.click(all);
    expect(all).toHaveAttribute("aria-pressed", "true");
  });

  it("explains an inactivity disconnect and returns to the lobby", async () => {
    const { server } = await enterRoom();

    act(() => {
      server.latest.serverEmit("kicked", { reason: "inactivity" });
      server.latest.serverEmit("disconnect", "io server disconnect");
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You were disconnected for being inactive.",
    );
    expect(
      screen.getByRole("region", { name: "Explore rooms" }),
    ).toBeInTheDocument();
    // A deliberate disconnect by the server must not be treated as a dropped connection.
    expect(server.createSocket).toHaveBeenCalledTimes(1);
  });

  it("closes the connection when the app unmounts", async () => {
    const { user, server, unmount } = setup();
    await joinRoom(user);
    await screen.findByRole("button", { name: "Account menu: Alice" });
    expect(server.latest.disconnected).toBe(false);

    unmount();

    expect(server.latest.disconnected).toBe(true);
  });
});

describe("room search", () => {
  async function enter(history: unknown[]) {
    const server = makeFakeServer();
    server.acks["room:join"] = () => ({ ok: true, history });
    const result = setup(server);
    await joinRoom(result.user);
    await screen.findByRole("combobox", { name: "Search messages" });
    return result;
  }

  it("searches room text and senders without exposing hidden or other-room messages", async () => {
    const { user } = await enter([
      message({ text: "Coffee with Bob", sentAt: at(1) }),
      message({ nickname: "Carol", text: "More COFFEE", sentAt: at(2) }),
      message({ roomSlug: "music", text: "Coffee elsewhere" }),
      { ...message({ text: "Coffee removed" }), banned: true },
      { ...message({ text: "Coffee reported" }), hidden: true },
    ]);
    const field = screen.getByRole("combobox", { name: "Search messages" });
    expect(field).toHaveAttribute("aria-expanded", "false");
    await user.click(field);
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.type(field, "cOfFeE");
    const dropdown = await screen.findByRole("region", {
      name: "Search in General",
    });
    const results = within(dropdown).getByRole("listbox", {
      name: "Message results",
    });
    expect(within(results).getAllByRole("option")).toHaveLength(2);
    expect(within(results).getAllByRole("option")[0]).toHaveTextContent(
      "More COFFEE",
    );

    expect(within(dropdown).getByRole("status")).toHaveTextContent("2 results");
    expect(results.querySelectorAll("mark")).toHaveLength(2);
    expect(results).not.toHaveTextContent(/elsewhere|removed|reported/);

    await user.clear(field);
    await user.type(field, "bob");

    const senderResults = screen.getByRole("listbox", {
      name: "Message results",
    });
    expect(within(senderResults).getAllByRole("option")).toHaveLength(1);
    expect(senderResults).toHaveTextContent("Coffee with Bob");
    expect(
      within(
        screen.getByRole("region", { name: "Search in General" }),
      ).getByRole("status"),
    ).toHaveTextContent("1 result");
  });

  it("focuses with the keyboard and hides results for empty or whitespace-only queries", async () => {
    const { user } = await enter([message({ text: "Something to find" })]);
    await user.keyboard("{Control>}f{/Control}");
    const field = screen.getByRole("combobox", { name: "Search messages" });
    await waitFor(() => expect(field).toHaveFocus());
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.type(field, "no such message");
    expect(screen.getByText("No messages found.")).toBeVisible();

    await user.clear(field);

    expect(field).toHaveValue("");
    expect(field).toHaveFocus();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(field).toHaveAttribute("aria-expanded", "false");
    await user.type(field, "   ");
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.clear(field);
    await user.type(field, "something");
    expect(screen.getByRole("listbox")).toHaveTextContent("Something to find");
    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("region", { name: "Search in General" }),
    ).toBeNull();
    const search = screen.getByRole("button", { name: "Search messages" });
    expect(search).toHaveFocus();
    await user.click(search);
    const reopened = screen.getByRole("combobox", { name: "Search messages" });
    expect(reopened).toHaveValue("something");
    expect(screen.getByRole("listbox")).toBeVisible();
    await user.click(screen.getByRole("log"));
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("searches words around images without matching or previewing image URLs", async () => {
    const gif = "https://media1.giphy.com/media/URL_ONLY_TOKEN/200.gif";
    const { user, server } = await enter([
      message({ text: `Coffee above\n${gif}\nCoffee below` }),
      message({ text: gif }),
    ]);
    receive(server, dm({ text: `Private coffee\n${gif}\nAfter the image` }));
    const field = screen.getByRole("combobox", { name: "Search messages" });
    await user.type(field, "URL_ONLY_TOKEN");
    expect(screen.getByText("No messages found.")).toBeVisible();
    await user.clear(field);
    await user.type(field, "coffee");
    const results = screen.getByRole("listbox");
    expect(within(results).getAllByRole("option")).toHaveLength(2);
    expect(results).toHaveTextContent("Coffee above");
    expect(results).toHaveTextContent("Coffee below");
    expect(results).toHaveTextContent("After the image");
    expect(results).not.toHaveTextContent(/giphy|URL_ONLY_TOKEN|https:/);
  });

  it("uses the timeline's current private participant metadata in search", async () => {
    const { user, server } = await enter([]);
    receive(
      server,
      dm({
        text: "Coffee received earlier",
        fromAvatar: "male",
        fromPicture: "lorelei:abc12345",
      }),
    );
    receive(server, fromMe(bob, "Coffee sent earlier"));
    receive(
      server,
      dm({
        id: "updated-partner",
        fromNickname: "Robert",
        fromAvatar: "female",
        text: "Profile updated",
      }),
    );

    const log = screen.getByRole("log");
    expect(
      within(log).getAllByText("Private message from Robert"),
    ).not.toHaveLength(0);
    expect(
      within(log).getByText("Private message to Robert"),
    ).toBeInTheDocument();

    const field = screen.getByRole("combobox", { name: "Search messages" });
    await user.type(field, "coffee");
    const results = screen.getByRole("listbox", { name: "Message results" });
    const incoming = within(results).getByRole("option", {
      name: /Coffee received earlier/,
    });
    const outgoing = within(results).getByRole("option", {
      name: /Coffee sent earlier/,
    });
    expect(incoming).toHaveTextContent("Private message from Robert");
    expect(outgoing).toHaveTextContent("Private message to Robert");
    expect(within(incoming).getByTitle("Female")).toBeInTheDocument();
    expect(incoming.querySelector("[data-picture]")).toBeNull();

    await user.clear(field);
    await user.type(field, "Robert");
    expect(
      within(
        screen.getByRole("listbox", { name: "Message results" }),
      ).getAllByRole("option"),
    ).toHaveLength(3);
  });

  it("searches sent and received private messages and jumps to the selected message", async () => {
    const { user, server } = await enter([
      message({ text: "Coffee in the room" }),
      message({
        guestId: ME,
        nickname: "Alice",
        text: "Coffee publicly from Alice",
      }),
      message({
        guestId: "guest-mod",
        nickname: "Ada Mod",
        role: "moderator",
        text: "Coffee moderated",
      }),
    ]);
    const incoming = dm({ text: "Coffee privately from Bob" });
    receive(server, incoming);
    receive(server, fromMe(bob, "Coffee privately from Alice"));
    const target = document.querySelector<HTMLElement>(
      `[data-nav-id="${incoming.id}"]`,
    )!;
    target.scrollIntoView = vi.fn();
    await user.type(
      screen.getByRole("combobox", { name: "Search messages" }),
      "coffee",
    );
    const results = screen.getByRole("listbox");
    expect(within(results).getAllByRole("option")).toHaveLength(5);
    expect(
      within(results).queryByRole("img", { name: "Private message" }),
    ).toBeNull();
    const incomingResult = within(results).getByRole("option", {
      name: /Coffee privately from Bob/,
    });
    const outgoingResult = within(results).getByRole("option", {
      name: /Coffee privately from Alice/,
    });
    const publicResult = within(results).getByRole("option", {
      name: /Coffee publicly from Alice/,
    });
    const moderatorResult = within(results).getByRole("option", {
      name: /Coffee moderated/,
    });
    expect(incomingResult.closest("li")).toHaveAttribute("data-side", "left");
    expect(outgoingResult.closest("li")).toHaveAttribute("data-side", "right");
    expect(
      within(incomingResult).getByText("Private message from Bob"),
    ).toBeVisible();
    expect(
      within(outgoingResult).getByText("Private message to Bob"),
    ).toBeVisible();
    expect(incomingResult.querySelector("time")).toHaveTextContent(
      "a few seconds ago",
    );
    expect(incomingResult.querySelector("time")).toHaveAttribute(
      "datetime",
      target.closest("li")!.querySelector("time")!.getAttribute("datetime"),
    );
    expect(publicResult.closest("li")).toHaveAttribute("data-side", "right");
    expect(
      within(results)
        .getByRole("option", { name: /Coffee in the room/ })
        .closest("li"),
    ).toHaveAttribute("data-side", "left");
    for (const result of [incomingResult, outgoingResult]) {
      expect(within(result).getByText("Private message")).toBeInTheDocument();
    }
    for (const [result, text, variant] of [
      [incomingResult, "Coffee privately from Bob", "private"],
      [outgoingResult, "Coffee privately from Alice", "private"],
      [publicResult, "Coffee publicly from Alice", "sent"],
      [moderatorResult, "Coffee moderated", "moderator"],
      [
        within(results).getByRole("option", { name: /Coffee in the room/ }),
        "Coffee in the room",
        "received",
      ],
    ] as const) {
      expect(result.closest("li")).toHaveAttribute(
        "data-message-variant",
        variant,
      );
      const original = screen
        .getAllByText(text)
        .find((element) => !results.contains(element));
      expect(original?.closest("[data-message-variant]")).toHaveAttribute(
        "data-message-variant",
        variant,
      );
    }
    await user.click(
      within(results).getByRole("option", {
        name: /Coffee privately from Bob/,
      }),
    );
    expect(screen.queryByRole("listbox")).toBeNull();
    await waitFor(() => expect(target).toHaveFocus());
    expect(target).toHaveAttribute("data-search-match");
  });

  it("jumps to a result with Enter and highlights the original message", async () => {
    const item = message({ text: "Find this message" });
    const { user } = await enter([item]);
    const target = document.querySelector<HTMLElement>(
      `[data-nav-id="${item.id}"]`,
    )!;
    target.scrollIntoView = vi.fn();
    await user.type(
      screen.getByRole("combobox", { name: "Search messages" }),
      "find",
    );
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("option")).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(screen.queryByRole("listbox")).toBeNull();
    await waitFor(() => expect(target).toHaveFocus());
    expect(target).toHaveAttribute("data-search-match");
  });

  it("resets the query and results when switching rooms", async () => {
    const { user } = await enter([
      message({ text: "General message" }),
      message({ roomSlug: "music", text: "Music message" }),
    ]);
    await user.type(
      screen.getByRole("combobox", { name: "Search messages" }),
      "general",
    );
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    await leaveRoom(user);
    expect(
      screen.queryByRole("combobox", { name: "Search messages" }),
    ).toBeNull();
    await user.click(
      await screen.findByRole("button", { name: /^Join Music/ }),
    );
    const field = await screen.findByRole("combobox", {
      name: "Search messages",
    });
    await user.click(field);
    expect(field).toHaveValue("");
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.type(field, "message");
    const dropdown = await screen.findByRole("region", {
      name: "Search in Music",
    });
    expect(within(dropdown).getByRole("listbox")).toHaveTextContent(
      "Music message",
    );
    expect(within(dropdown).getByRole("listbox")).not.toHaveTextContent(
      "General message",
    );
  });
});

describe("message history", () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1200);
  });
  afterEach(() => vi.restoreAllMocks());

  const shown = () =>
    within(screen.getByRole("log"))
      .queryAllByText(/^(earlier|between|later|elsewhere)/)
      .map((node) => node.textContent);

  async function joinWithHistory(history: unknown, live: unknown[] = []) {
    const server = makeFakeServer();
    server.acks["room:join"] = () => {
      // The server delivers live messages before it acknowledges the join.
      live.forEach((m) => server.latest.serverEmit("message:new", m));
      return { ok: true, history };
    };
    const result = setup(server);
    await joinRoom(result.user);
    await screen.findByRole("log", { name: "General" });
    return result;
  }

  it("shows the room's earlier messages to a guest who joins", async () => {
    await joinWithHistory([
      message({ text: "earlier one", sentAt: at(1) }),
      message({ text: "earlier two", sentAt: at(2) }),
    ]);

    expect(shown()).toEqual(["earlier one", "earlier two"]);
  });

  it("clears the visible history only for the room named by the server", async () => {
    const { server } = await joinWithHistory([
      message({ text: "earlier one", sentAt: at(1) }),
    ]);
    act(() =>
      server.latest.serverEmit("room:history:cleared", { roomSlug: "other" }),
    );
    expect(shown()).toEqual(["earlier one"]);
    act(() =>
      server.latest.serverEmit("room:history:cleared", { roomSlug: "general" }),
    );
    expect(shown()).toEqual([]);
  });

  it("shows a message once when it is both in the history and delivered live", async () => {
    const duplicate = message({ text: "earlier one", sentAt: at(1) });

    await joinWithHistory([duplicate], [duplicate]);

    expect(shown()).toEqual(["earlier one"]);
  });

  it("puts history and live messages in the order they were sent", async () => {
    await joinWithHistory(
      [
        message({ text: "earlier one", sentAt: at(1) }),
        message({ text: "later one", sentAt: at(3) }),
      ],
      [message({ text: "between them", sentAt: at(2) })],
    );

    expect(shown()).toEqual(["earlier one", "between them", "later one"]);
  });

  it("keeps messages that arrive after joining at the end", async () => {
    const { server } = await joinWithHistory([
      message({ text: "earlier one", sentAt: at(1) }),
    ]);

    act(() =>
      server.latest.serverEmit(
        "message:new",
        message({ text: "later one", sentAt: new Date().toISOString() }),
      ),
    );

    expect(shown()).toEqual(["earlier one", "later one"]);
  });

  it("ignores history entries that belong to another room", async () => {
    await joinWithHistory([
      message({ text: "earlier one", sentAt: at(1) }),
      message({ roomSlug: "music", text: "elsewhere", sentAt: at(2) }),
    ]);

    expect(shown()).toEqual(["earlier one"]);
  });

  it.each([
    ["missing", undefined],
    ["not a list", "oops"],
    ["null", null],
  ])("copes with a history that is %s", async (_label, history) => {
    await joinWithHistory(history);

    expect(shown()).toEqual([]);
    expect(screen.getByLabelText("Message")).not.toBeLocked();
  });

  it("leaves a room's history behind when moving to another room", async () => {
    const { user } = await joinWithHistory([
      message({ text: "earlier one", sentAt: at(1) }),
    ]);

    await leaveRoom(user);
    await user.click(
      await screen.findByRole("button", { name: /^Join Music/ }),
    );
    await screen.findByRole("log", { name: "Music" });

    expect(shown()).toEqual([]);
  });
});

describe("banned authors", () => {
  const PLACEHOLDER = "This user was banned";
  const placeholder = (id: string, sentAt: string, roomSlug = "general") => ({
    id,
    roomSlug,
    sentAt,
    banned: true,
  });

  const log = () => within(screen.getByRole("log"));

  async function joinWith(history: unknown[] = [], live: unknown[] = []) {
    const server = makeFakeServer();
    server.acks["room:join"] = () => {
      live.forEach((m) => server.latest.serverEmit("message:new", m));
      return { ok: true, history };
    };
    const result = setup(server);
    await joinRoom(result.user);
    await screen.findByRole("log", { name: "General" });
    return result;
  }

  const redact = (
    server: ReturnType<typeof makeFakeServer>,
    payload: unknown,
  ) => act(() => server.latest.serverEmit("message:redacted", payload));

  it("replaces a message on screen when the server says its author was banned", async () => {
    const bad = message({ text: "something awful", nickname: "Mallory" });
    const { server } = await joinWith();
    act(() => server.latest.serverEmit("message:new", bad));
    expect(log().getByText("something awful")).toBeInTheDocument();

    redact(server, { roomSlug: "general", ids: [bad.id], guestIds: [] });

    expect(log().queryByText("something awful")).not.toBeInTheDocument();
    expect(log().queryByText("Mallory")).not.toBeInTheDocument();
    expect(log().getByText(PLACEHOLDER)).toBeInTheDocument();
  });

  it("also replaces that guest's older messages, which the server may no longer hold", async () => {
    const older = message({
      guestId: "guest-mal",
      text: "old rant",
      sentAt: at(1),
    });
    const newer = message({
      guestId: "guest-mal",
      text: "new rant",
      sentAt: at(3),
    });
    const innocent = message({
      guestId: "guest-bob",
      text: "fine",
      sentAt: at(2),
    });
    const { server } = await joinWith([], [older, innocent, newer]);

    redact(server, { roomSlug: "general", ids: [], guestIds: ["guest-mal"] });

    expect(log().queryByText("old rant")).not.toBeInTheDocument();
    expect(log().queryByText("new rant")).not.toBeInTheDocument();
    expect(log().getByText("fine")).toBeInTheDocument();
    expect(log().getAllByText(PLACEHOLDER)).toHaveLength(2);
  });

  it("leaves everyone else's messages alone", async () => {
    const bad = message({ text: "awful" });
    const fine = message({
      guestId: "guest-carol",
      nickname: "Carol",
      text: "lovely",
    });
    const { server } = await joinWith([], [bad, fine]);

    redact(server, { roomSlug: "general", ids: [bad.id], guestIds: [] });

    expect(log().getByText("lovely")).toBeInTheDocument();
    expect(log().getByText("Carol")).toBeInTheDocument();
  });

  it("keeps the order of the conversation", async () => {
    const first = message({ text: "first", sentAt: at(1) });
    const bad = message({ text: "awful", sentAt: at(2) });
    const last = message({ text: "last", sentAt: at(3) });
    const { server } = await joinWith([], [first, bad, last]);

    redact(server, { roomSlug: "general", ids: [bad.id], guestIds: [] });

    const firstItem = log().getByText("first").closest("li")!;
    const placeholderItem = log().getByText(PLACEHOLDER).closest("li")!;
    const lastItem = log().getByText("last").closest("li")!;
    expect(
      firstItem.compareDocumentPosition(placeholderItem) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      placeholderItem.compareDocumentPosition(lastItem) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("ignores a notice about another room", async () => {
    const bad = message({ text: "awful" });
    const { server } = await joinWith([], [bad]);

    redact(server, {
      roomSlug: "music",
      ids: [bad.id],
      guestIds: [bad.guestId],
    });

    expect(log().getByText("awful")).toBeInTheDocument();
  });

  it.each([
    ["nothing", undefined],
    ["null", null],
    ["no lists", { roomSlug: "general" }],
    ["lists of the wrong kind", { roomSlug: "general", ids: "x", guestIds: 3 }],
  ])("copes with a notice that carries %s", async (_label, payload) => {
    const bad = message({ text: "awful" });
    const { server } = await joinWith([], [bad]);

    redact(server, payload);

    expect(log().getByText("awful")).toBeInTheDocument();
  });

  it("shows a placeholder that comes with the room's history", async () => {
    await joinWith([
      message({ text: "before", sentAt: at(1) }),
      placeholder("gone", at(2)),
      message({ text: "after", sentAt: at(3) }),
    ]);

    expect(log().getByText(PLACEHOLDER)).toBeInTheDocument();
    expect(log().getByText("before")).toBeInTheDocument();
    expect(log().getByText("after")).toBeInTheDocument();
  });

  // The guest may already have seen the message live; the history is newer news about it.
  it("lets a placeholder in the history replace a copy that was delivered live", async () => {
    const bad = message({ text: "awful", sentAt: at(1) });

    await joinWith([placeholder(bad.id, bad.sentAt)], [bad]);

    expect(log().queryByText("awful")).not.toBeInTheDocument();
    expect(log().getAllByText(PLACEHOLDER)).toHaveLength(1);
  });

  it("does not let a late live copy bring a replaced message back", async () => {
    const bad = message({ text: "awful", sentAt: at(1) });
    const { server } = await joinWith([placeholder(bad.id, bad.sentAt)]);

    act(() => server.latest.serverEmit("message:new", bad));

    expect(log().queryByText("awful")).not.toBeInTheDocument();
    expect(log().getAllByText(PLACEHOLDER)).toHaveLength(1);
  });

  it("ignores a placeholder that belongs to another room", async () => {
    await joinWith([placeholder("x", at(1), "music")]);

    expect(log().queryByText(PLACEHOLDER)).not.toBeInTheDocument();
  });

  it("tells a banned guest why they were disconnected and returns to the lobby", async () => {
    const { server } = await joinWith();

    act(() => {
      server.latest.serverEmit("kicked", { reason: "banned" });
      server.latest.serverEmit("disconnect", "io server disconnect");
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You are banned from this chat.",
    );
    expect(
      screen.getByRole("region", { name: "Explore rooms" }),
    ).toBeInTheDocument();
    expect(server.createSocket).toHaveBeenCalledTimes(1);
  });
});

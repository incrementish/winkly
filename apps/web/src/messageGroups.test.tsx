import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { App, stubRooms } from "./test/app";
import { makeFakeServer } from "./test/fakeSocket";
import { saveShowMovements } from "./preferences";
import { MessageLog } from "./components/chat/MessageLog/MessageLog";

const BOB = { guestId: "guest-bob", nickname: "Bob" };
const CAROL = { guestId: "guest-carol", nickname: "Carol" };

beforeEach(() => stubRooms());

async function enter() {
  const server = makeFakeServer({ others: [BOB, CAROL] });
  const user = userEvent.setup();
  render(<App createSocket={server.createSocket} />);
  await user.click(await screen.findByRole("button", { name: "Join General" }));
  await user.type(await screen.findByLabelText("Nickname"), "Alice");
  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("log", { name: "General" });

  return { user, server };
}

let n = 0;
const said = (
  from: { guestId: string; nickname: string },
  text: string,
  second: number,
) => ({
  id: `m${++n}`,
  roomSlug: "general",
  guestId: from.guestId,
  nickname: from.nickname,
  text,
  sentAt: new Date(Date.UTC(2026, 9, 3, 12, 0, second)).toISOString(),
});

const emit = (
  server: ReturnType<typeof makeFakeServer>,
  ...messages: object[]
) =>
  act(() => {
    for (const message of messages) {
      server.latest.serverEmit("message:new", message);
    }
  });

// The guest's own arrival is the first line of every room, which these tests are not about.
const rows = () =>
  within(screen.getByRole("log"))
    .getAllByRole("listitem")
    .filter((row) => !row.textContent?.startsWith("You joined the room."));

describe("messages by the same person", () => {
  it.each([false, true])(
    "pauses for mouse hover only when the screen supports hover (touch: %s)",
    (touch) => {
      vi.stubGlobal(
        "matchMedia",
        vi.fn((query: string) => ({
          media: query,
          matches: touch && query === "(hover: none)",
        })),
      );
      const onHoverChange = vi.fn();
      render(
        <MessageLog label="General" onHoverChange={onHoverChange}>
          <li data-message-variant="room">A message</li>
        </MessageLog>,
      );
      fireEvent.pointerOver(screen.getByText("A message"), {
        pointerType: "mouse",
      });
      if (touch) expect(onHoverChange).not.toHaveBeenCalled();
      else expect(onHoverChange).toHaveBeenCalledWith(true);
    },
  );

  it("keeps consecutive messages in separate bubbles with an actionable avatar", async () => {
    const { server } = await enter();
    const last = said(BOB, "last", 3);
    emit(server, said(BOB, "first", 1), said(BOB, "middle", 2), last);
    act(() => {
      server.latest.serverEmit("reaction:update", {
        roomSlug: "general",
        messageId: last.id,
        reactions: [{ emoji: "\u{1F44D}", users: [CAROL] }],
      });
    });
    const row = rows()[0];
    expect(row.querySelector("time")?.parentElement).toHaveClass("px-3");
    expect(row.querySelector("[data-bar]")).not.toHaveClass("px-3");
    const avatar = row
      .querySelector('[aria-label="Profile: Bob"]')
      ?.closest(".absolute");
    expect(avatar).toHaveClass("bottom-0");
    expect(
      avatar?.parentElement?.querySelector("[data-message-id]"),
    ).toHaveTextContent("last");
    const chip = within(row).getByRole("button", { name: /Carol/ });
    expect(avatar?.parentElement).not.toContainElement(chip);
    const bubbles = ["first", "middle", "last"].map((text) =>
      within(row).getByText(text),
    );
    for (const bubble of bubbles)
      expect(bubble).toHaveClass("rounded-2xl", "rounded-bl-sm");
    expect(row.querySelectorAll("[data-message]")).toHaveLength(3);
    expect(bubbles[0].closest("[data-message]")?.parentElement).toHaveClass(
      "gap-1",
    );
    expect(
      within(row).getAllByRole("button", { name: "Actions for Bob" }),
    ).toHaveLength(3);
  });

  it("pauses following and counts new messages while the pointer moves within a message group", async () => {
    const { server } = await enter();
    emit(server, said(BOB, "first", 1));
    const page = document.documentElement;
    const height = Object.getOwnPropertyDescriptor(page, "scrollHeight");
    const viewport = Object.getOwnPropertyDescriptor(page, "clientHeight");
    let totalHeight = 1200;
    Object.defineProperty(page, "scrollHeight", {
      configurable: true,
      get: () => totalHeight,
    });
    Object.defineProperty(page, "clientHeight", {
      configurable: true,
      value: 600,
    });
    try {
      page.scrollTop = 600;
      fireEvent.scroll(window);
      page.scrollTop = 600;
      fireEvent.scroll(window);
      const row = rows()[0];
      const avatar = within(row).getByRole("button", { name: "Profile: Bob" });
      const name = within(row).getByText("Bob");
      const text = within(row).getByText("first");
      const tool = within(row).getByRole("button", { name: "Actions for Bob" });
      fireEvent.pointerOver(name, { pointerType: "mouse" });
      fireEvent.pointerOut(name, {
        pointerType: "mouse",
        relatedTarget: avatar,
      });
      fireEvent.pointerOver(avatar, {
        pointerType: "mouse",
        relatedTarget: name,
      });
      fireEvent.pointerOut(avatar, {
        pointerType: "mouse",
        relatedTarget: text,
      });
      fireEvent.pointerOver(text, {
        pointerType: "mouse",
        relatedTarget: avatar,
      });
      fireEvent.pointerOut(text, { pointerType: "mouse", relatedTarget: tool });
      fireEvent.pointerOver(tool, {
        pointerType: "mouse",
        relatedTarget: text,
      });
      totalHeight = 1400;
      emit(server, said(BOB, "second", 2), said(CAROL, "third", 3));
      expect(page.scrollTop).toBe(600);
      expect(screen.getByText("2 new messages")).toBeVisible();
      fireEvent.pointerOut(tool, {
        pointerType: "mouse",
        relatedTarget: document.body,
      });
      await waitFor(() =>
        expect(screen.queryByText("2 new messages")).toBeNull(),
      );
      expect(page.scrollTop).toBe(1400);

      page.scrollTop = 800;
      fireEvent.scroll(window);
      page.scrollTop = 800;
      fireEvent.scroll(window);
      const last = screen.getByText("third");
      fireEvent.pointerOver(last, { pointerType: "mouse" });
      page.scrollTop = 300;
      fireEvent.scroll(window);
      totalHeight = 1600;
      emit(server, said(CAROL, "fourth", 4));
      expect(screen.getByText("1 new message")).toBeVisible();
      expect(page.scrollTop).toBe(300);
      fireEvent.pointerOut(last, {
        pointerType: "mouse",
        relatedTarget: document.body,
      });
      await waitFor(() =>
        expect(screen.queryByText("1 new message")).toBeNull(),
      );
      expect(page.scrollTop).toBe(300);
    } finally {
      if (height) Object.defineProperty(page, "scrollHeight", height);
      else Reflect.deleteProperty(page, "scrollHeight");
      if (viewport) Object.defineProperty(page, "clientHeight", viewport);
      else Reflect.deleteProperty(page, "clientHeight");
    }
  });

  it("keeps following paused while the pointer moves into the reaction picker", async () => {
    const { server } = await enter();
    emit(server, said(BOB, "first", 1));
    const row = rows()[0];
    const first = within(row).getByText("first");
    fireEvent.pointerOver(first, { pointerType: "mouse" });
    fireEvent.click(within(row).getByRole("button", { name: "Add reaction" }));
    const panel = await screen.findByRole("dialog", { name: "Add reaction" });
    fireEvent.pointerOut(first, { pointerType: "mouse", relatedTarget: panel });
    fireEvent.pointerOver(panel, {
      pointerType: "mouse",
      relatedTarget: first,
    });
    emit(server, said(CAROL, "next", 2));
    expect(screen.getByText("1 new message")).toBeVisible();
    fireEvent.pointerOut(panel, {
      pointerType: "mouse",
      relatedTarget: document.body,
    });
    await waitFor(() => expect(screen.queryByText("1 new message")).toBeNull());
  });

  it("keeps the log virtualized on a click and expands it only for text selection", async () => {
    const { server } = await enter();
    emit(server, said(BOB, "select this message", 1));
    const log = screen.getByRole("log");
    const text = within(log).getByText("select this message");
    const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    try {
      expect(log).toHaveStyle({ display: "block" });
      fireEvent.pointerDown(text, { pointerType: "mouse", button: 0 });
      expect(log).toHaveStyle({ display: "block" });
      const range = document.createRange();
      range.setStart(text.firstChild!, 0);
      range.setEnd(text.firstChild!, 6);
      const selection = document.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      fireEvent(document, new Event("selectionchange"));
      expect(log.style.display).toBe("");
      fireEvent.pointerUp(window);
      selection.removeAllRanges();
      fireEvent(document, new Event("selectionchange"));
      expect(log).toHaveStyle({ display: "block" });
    } finally {
      scrollBy.mockRestore();
    }
  });

  it("keeps the last visible range instead of expanding hidden chat history", async () => {
    const entries = Array.from({ length: 200 }, (_, index) => (
      <li key={index} data-nav-id={`cached-${index}`}>
        Message {index}
      </li>
    ));
    const { rerender } = render(
      <MessageLog label="Cached">{entries}</MessageLog>,
    );
    const log = screen.getByRole("log", { name: "Cached" });
    await waitFor(() => expect(log.children.length).toBeGreaterThan(0));
    const visible = Array.from(log.children, (element) => element.textContent);
    expect(visible.length).toBeLessThan(entries.length);
    rerender(
      <MessageLog label="Cached" active={false}>
        {entries}
      </MessageLog>,
    );
    expect(Array.from(log.children, (element) => element.textContent)).toEqual(
      visible,
    );
    rerender(
      <MessageLog label="Cached" active={false}>
        {[]}
      </MessageLog>,
    );
    expect(log.children).toHaveLength(0);
  });

  it("are shown together under one name, with the time of the last", async () => {
    const { server } = await enter();

    emit(
      server,
      said(BOB, "first", 1),
      said(BOB, "second", 2),
      said(BOB, "third", 9),
    );

    expect(rows()).toHaveLength(1);
    const row = within(rows()[0]);
    expect(row.getAllByText("Bob")).toHaveLength(1);
    expect(row.getByText("first")).toBeInTheDocument();
    expect(row.getByText("second")).toBeInTheDocument();
    expect(row.getByText("third")).toBeInTheDocument();
    expect(rows()[0].querySelector("time")).toHaveAttribute(
      "datetime",
      "2026-10-03T12:00:09.000Z",
    );
    expect(rows()[0].querySelectorAll("time")).toHaveLength(1);
  });

  it("start a new group when somebody else has written in between", async () => {
    const { server } = await enter();

    emit(
      server,
      said(BOB, "one", 1),
      said(CAROL, "two", 2),
      said(BOB, "three", 3),
    );

    expect(rows().map((row) => row.textContent)).toEqual([
      expect.stringContaining("one"),
      expect.stringContaining("two"),
      expect.stringContaining("three"),
    ]);
  });

  it("start a new group when something happened in between, such as somebody coming in", async () => {
    saveShowMovements(true);
    const { server } = await enter();
    emit(server, said(BOB, "before", 1));

    act(() =>
      server.latest.serverEmit("room:event", {
        id: "dan-in",
        roomSlug: "general",
        event: "joined",
        guestId: "guest-dan",
        nickname: "Dan",
        sentAt: new Date(Date.UTC(2026, 9, 3, 12, 0, 3)).toISOString(),
      }),
    );
    emit(server, said(BOB, "after", 5));

    expect(rows()).toHaveLength(3);
    expect(rows()[1]).toHaveAttribute("data-kind", "status");
  });

  it("are grouped on the guest's own side too, without a name that is not theirs", async () => {
    const { server } = await enter();

    emit(
      server,
      said({ guestId: "guest-me", nickname: "Alice" }, "mine one", 1),
      said({ guestId: "guest-me", nickname: "Alice" }, "mine two", 2),
    );

    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveAttribute("data-side", "right");
  });

  it("are still one stop each for the arrow keys", async () => {
    const { user, server } = await enter();
    emit(server, said(BOB, "one", 1), said(BOB, "two", 2));
    const stops = () =>
      Array.from(document.querySelectorAll<HTMLElement>("[data-nav-id]"));

    expect(stops()).toHaveLength(2);

    stops()[1].focus();
    await user.keyboard("{ArrowUp}");

    expect(stops()[0]).toHaveFocus();
  });
});

describe("choosing the person to write to", () => {
  it("is done with their message and opens no menu", async () => {
    const { user, server } = await enter();
    emit(server, said(BOB, "one", 1), said(BOB, "two", 2));

    await user.click(within(rows()[0]).getByText("two"));

    expect(screen.queryByRole("menu")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Back to the room" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("textbox", { name: "Message to Bob" }),
      ).toBeInTheDocument(),
    );
  });

  it("has nothing to click on the guest's own messages", async () => {
    const { user, server } = await enter();

    emit(server, said({ guestId: "guest-me", nickname: "Alice" }, "mine", 1));

    expect(within(rows()[0]).queryByText("Alice")).toBeNull();
    await user.click(within(rows()[0]).getByText("mine"));
    expect(
      screen.queryByRole("button", { name: "Back to the room" }),
    ).toBeNull();
  });

  it.each(["{Enter}", " "])("opens from the message with %s", async (key) => {
    const { user, server } = await enter();
    emit(server, said(BOB, "one", 1));

    within(rows()[0])
      .getByText("one")
      .closest<HTMLElement>("[data-nav-id]")!
      .focus();
    await user.keyboard(key);

    expect(
      await screen.findByRole("textbox", { name: "Message to Bob" }),
    ).toBeInTheDocument();
  });

  it("leaves names inert, opens chats from messages and profiles from avatars", async () => {
    const { user, server } = await enter();
    emit(server, said(BOB, "one", 1));
    const element = rows()[0];
    const row = within(element);
    const writingTo = () =>
      screen.queryByRole("textbox", { name: "Message to Bob" });

    expect(row.queryByRole("button", { name: "Bob" })).toBeNull();
    await user.click(row.getByText("Bob"));
    expect(writingTo()).toBeNull();
    expect(element).toBeInTheDocument();

    await user.click(row.getByText("one"));
    await waitFor(() => expect(writingTo()).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Back to the room" }));
    await waitFor(() => expect(writingTo()).toBeNull());

    await user.click(rows()[0].querySelector<HTMLElement>("[data-avatar]")!);
    expect(
      await screen.findByRole("dialog", { name: /^Profile: Bob/ }),
    ).toBeVisible();
    expect(writingTo()).toBeNull();
  });

  it("keeps the message clickable for somebody online outside the room", async () => {
    const { user, server } = await enter();
    emit(server, said(BOB, "bye", 1));
    act(() => {
      server.latest.serverEmit("room:presence", {
        roomSlug: "general",
        members: [{ guestId: "guest-me", nickname: "Alice" }, CAROL],
      });
      server.latest.serverEmit("dm:presence", {
        guestIds: [BOB.guestId],
        members: [BOB],
      });
    });

    expect(
      within(rows()[0]).getByText("bye").closest(".cursor-pointer"),
    ).not.toBeNull();

    await user.click(within(rows()[0]).getByText("bye"));

    expect(
      await screen.findByRole("textbox", { name: "Message to Bob" }),
    ).toBeInTheDocument();
  });
});

describe("in a private conversation", () => {
  const dm = (text: string, second: number, from = BOB) => ({
    id: `d${++n}`,
    fromGuestId: from.guestId,
    fromNickname: from.nickname,
    fromRole: "guest",
    fromAvatar: "other",
    toGuestId: from === BOB ? "guest-me" : BOB.guestId,
    toNickname: from === BOB ? "Alice" : "Bob",
    toAvatar: "other",
    text,
    sentAt: new Date(Date.UTC(2026, 9, 3, 12, 0, second)).toISOString(),
  });

  it("what a person wrote one after another is shown together, and clicking does nothing", async () => {
    const { user, server } = await enter();
    act(() => {
      server.latest.serverEmit("dm:new", dm("psst", 1));
      server.latest.serverEmit("dm:new", dm("are you there", 2));
    });

    // In the room's log the private messages are grouped as well.
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveAttribute("data-kind", "direct");
    expect(
      within(rows()[0]).getAllByText("Private message from Bob"),
    ).toHaveLength(1);

    await user.click(
      within(screen.getByRole("list", { name: "People" })).getByRole("button", {
        name: "Message Bob",
      }),
    );
    const log = within(
      await screen.findByRole("log", { name: "Private chat with Bob" }),
    );

    expect(
      await screen.findByRole("textbox", { name: "Message to Bob" }),
    ).toBeInTheDocument();
    expect(log.getAllByRole("listitem")).toHaveLength(1);
    expect(log.getAllByText("Bob")).toHaveLength(1);
    expect(log.queryByRole("button", { name: "Bob" })).toBeNull();
    await user.click(log.getByText("Bob"));
    await user.click(log.getByText("psst"));
    expect(
      screen.getByRole("log", { name: "Private chat with Bob" }),
    ).toBeVisible();
  });

  it("keeps private messages clickable for somebody online outside the room", async () => {
    const { user, server } = await enter();
    act(() => server.latest.serverEmit("dm:new", dm("psst", 1)));
    const bubble = () =>
      within(rows()[0]).getByText("psst").closest("[data-message-id]");

    expect(bubble()).toHaveClass("cursor-pointer");

    act(() => {
      server.latest.serverEmit("room:presence", {
        roomSlug: "general",
        members: [{ guestId: "guest-me", nickname: "Alice" }, CAROL],
      });
      server.latest.serverEmit("dm:presence", {
        guestIds: [BOB.guestId],
        members: [BOB],
      });
    });

    expect(bubble()).toHaveClass("cursor-pointer");

    await user.click(within(rows()[0]).getByText("psst"));
    expect(
      await screen.findByRole("textbox", { name: "Message to Bob" }),
    ).toBeInTheDocument();
  });
});

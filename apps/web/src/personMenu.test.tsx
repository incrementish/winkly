import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { App, openMessageMenu, stubRooms } from "./test/app";
import { makeFakeServer } from "./test/fakeSocket";

const ME = { guestId: "guest-me", nickname: "Alice" };
const BOB = { guestId: "guest-bob", nickname: "Bob" };

beforeEach(() => stubRooms());

async function enter() {
  const server = makeFakeServer({ others: [BOB] });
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
const say = (
  server: ReturnType<typeof makeFakeServer>,
  from: { guestId: string; nickname: string },
  text: string,
  role = "guest",
) =>
  act(() =>
    server.latest.serverEmit("message:new", {
      id: `m${++n}`,
      roomSlug: "general",
      ...from,
      role,
      text,
      sentAt: new Date(Date.UTC(2026, 9, 3, 12, 0, n)).toISOString(),
    }),
  );

describe("message person actions", () => {
  it("offers a neutral menu with profile, chat, block, and report actions, without guest favorites", async () => {
    const { user, server } = await enter();
    say(server, BOB, "from bob");
    say(server, ME, "from me");
    say(server, { guestId: "mod", nickname: "Mod" }, "from mod", "moderator");

    const row = within(screen.getByText("from bob").closest("li")!);
    expect(row.getByRole("button", { name: "Actions for Bob" })).toHaveClass(
      "text-neutral-300",
    );
    expect(row.queryByRole("button", { name: "Report message" })).toBeNull();
    expect(row.queryByRole("button", { name: "Message Bob" })).toBeNull();
    const menu = await openMessageMenu(user, "from bob");
    for (const name of [
      "View profile",
      "Private chat",
      "Block",
      "Report message",
    ])
      expect(menu.getByRole("menuitem", { name })).toBeInTheDocument();
    expect(
      menu.queryByRole("menuitem", { name: "Add to favorites" }),
    ).toBeNull();
    await user.keyboard("{Escape}");
    for (const text of ["from me", "from mod"]) {
      const other = within(screen.getByText(text).closest("li")!);
      expect(other.queryByRole("button", { name: /^Block / })).toBeNull();
      expect(
        other.queryByRole("button", { name: "Report message" }),
      ).toBeNull();
    }
  });

  it("opens the sender's profile directly from the hover bar", async () => {
    const { user, server } = await enter();
    say(server, BOB, "from bob");
    await user.click(
      (await openMessageMenu(user, "from bob")).getByRole("menuitem", {
        name: "View profile",
      }),
    );
    const profile = await screen.findByRole("dialog", { name: "Profile: Bob" });
    expect(within(profile).getByText("Bob")).toBeInTheDocument();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(
      screen.queryByRole("textbox", { name: "Message to Bob" }),
    ).toBeNull();
  });

  it("opens the sender's chat from the message menu", async () => {
    const { user, server } = await enter();
    say(server, BOB, "from bob");
    await user.click(
      (await openMessageMenu(user, "from bob")).getByRole("menuitem", {
        name: "Private chat",
      }),
    );
    expect(
      await screen.findByRole("textbox", { name: "Message to Bob" }),
    ).toBeInTheDocument();
  });

  it("opens the chat by clicking the message, not the sender's name", async () => {
    const { user, server } = await enter();
    say(server, BOB, "from bob");
    await user.click(
      within(screen.getByRole("log")).getByText("Bob", { selector: "span" }),
    );
    expect(
      screen.queryByRole("textbox", { name: "Message to Bob" }),
    ).toBeNull();
    await user.click(within(screen.getByRole("log")).getByText("from bob"));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(
      screen.getByRole("textbox", { name: "Message to Bob" }),
    ).toBeInTheDocument();
  });

  it("blocks directly and then offers to unblock", async () => {
    const { user, server } = await enter();
    say(server, BOB, "from bob");
    await user.click(
      (await openMessageMenu(user, "from bob")).getByRole("menuitem", {
        name: "Block",
      }),
    );
    await waitFor(() =>
      expect(server.latest.emittedEvents("dm:block")).toEqual([
        { guestId: BOB.guestId },
      ]),
    );
    expect(screen.queryByRole("menu")).toBeNull();
    await user.click(
      (await openMessageMenu(user, "from bob")).getByRole("menuitem", {
        name: "Unblock",
      }),
    );
    await waitFor(() =>
      expect(server.latest.emittedEvents("dm:unblock")).toEqual([
        { guestId: BOB.guestId },
      ]),
    );
    expect(
      (await openMessageMenu(user, "from bob")).getByRole("menuitem", {
        name: "Block",
      }),
    ).toBeInTheDocument();
  });

  it("surfaces a block failure", async () => {
    const { user, server } = await enter();
    say(server, BOB, "from bob");
    server.latest.acks["dm:block"] = () => ({
      ok: false,
      error: "unavailable",
    });
    await user.click(
      (await openMessageMenu(user, "from bob")).getByRole("menuitem", {
        name: "Block",
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The chat is temporarily unavailable",
    );
  });

  it("opens the report dialog directly and with the context-menu key", async () => {
    const { user, server } = await enter();
    say(server, BOB, "from bob");
    await user.click(
      (await openMessageMenu(user, "from bob")).getByRole("menuitem", {
        name: "Report message",
      }),
    );
    const report = await screen.findByRole("dialog", {
      name: "Report this message",
    });
    await waitFor(() =>
      expect(report.contains(document.activeElement)).toBe(true),
    );
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    within(screen.getByRole("log"))
      .getByText("from bob")
      .closest<HTMLElement>("[data-nav-id]")!
      .focus();
    await user.keyboard("{ContextMenu}");
    expect(
      await screen.findByRole("dialog", { name: "Report this message" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("also offers blocking on private messages in the room log", async () => {
    const { server } = await enter();
    act(() =>
      server.latest.serverEmit("dm:new", {
        id: "d1",
        fromGuestId: BOB.guestId,
        fromNickname: "Bob",
        fromRole: "guest",
        fromAvatar: "other",
        toGuestId: ME.guestId,
        toNickname: "Alice",
        toAvatar: "other",
        text: "psst",
        sentAt: new Date(Date.UTC(2026, 9, 3, 12, 0, 1)).toISOString(),
      }),
    );
    expect(
      within(screen.getByRole("log")).getByRole("button", {
        name: "Actions for Bob",
      }),
    ).toBeInTheDocument();
  });
});

describe("departed message authors", () => {
  it.each([true, false])(
    "keeps blocking available after the sender leaves (online: %s)",
    async (online) => {
      const { user, server } = await enter();
      say(server, BOB, "from bob");
      act(() => {
        server.latest.serverEmit("room:presence", {
          roomSlug: "general",
          members: [ME],
        });
        server.latest.serverEmit("dm:presence", {
          guestIds: [BOB.guestId],
          members: online ? [BOB] : [],
        });
      });
      const log = within(screen.getByRole("log"));
      const menu = await openMessageMenu(user, "from bob");
      expect(menu.getByRole("menuitem", { name: "Block" })).toBeEnabled();
      if (online)
        expect(
          menu.getByRole("menuitem", { name: "Private chat" }),
        ).not.toHaveAttribute("aria-disabled", "true");
      else
        expect(
          menu.getByRole("menuitem", { name: "Private chat" }),
        ).toHaveAttribute("aria-disabled", "true");
      await user.keyboard("{Escape}");
      if (online) {
        await user.click(log.getByText("from bob"));
        expect(
          await screen.findByRole("log", { name: "Private chat with Bob" }),
        ).toBeInTheDocument();
      }
    },
  );

  it("opens an existing private chat when the sender is offline", async () => {
    const { user, server } = await enter();
    say(server, BOB, "from bob");
    act(() => {
      server.latest.serverEmit("dm:new", {
        id: "d1",
        fromGuestId: BOB.guestId,
        fromNickname: "Bob",
        fromRole: "guest",
        fromAvatar: "other",
        toGuestId: ME.guestId,
        toNickname: "Alice",
        toAvatar: "other",
        text: "psst",
        sentAt: new Date(Date.UTC(2026, 9, 3, 12, 0, 1)).toISOString(),
      });
      server.latest.serverEmit("room:presence", {
        roomSlug: "general",
        members: [ME],
      });
      server.latest.serverEmit("dm:presence", {
        guestIds: [BOB.guestId],
        members: [],
      });
    });
    await user.click(screen.getByText("from bob"));
    expect(
      await screen.findByRole("log", { name: "Private chat with Bob" }),
    ).toBeInTheDocument();
  });
});

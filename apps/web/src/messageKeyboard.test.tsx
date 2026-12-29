import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { joinRoom, setup, stubRooms } from "./test/app";
import { makeFakeServer } from "./test/fakeSocket";
import { chat, person } from "./test/elements";

const BOB = { guestId: "guest-bob", nickname: "Bob" };
const ME = { guestId: "guest-me", nickname: "Alice" };

beforeEach(() => {
  stubRooms();
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
});
afterEach(() => vi.restoreAllMocks());

async function enter() {
  const server = makeFakeServer({ others: [BOB] });
  const { user } = setup(server);
  await joinRoom(user);
  await screen.findByRole("log", { name: "General" });

  return { user, server };
}

let n = 0;
const say = (
  server: ReturnType<typeof makeFakeServer>,
  from: { guestId: string; nickname: string },
  text: string,
  extra: Record<string, unknown> = {},
) =>
  act(() =>
    server.latest.serverEmit("message:new", {
      id: `m${++n}`,
      roomSlug: "general",
      guestId: from.guestId,
      nickname: from.nickname,
      text,
      sentAt: new Date(Date.now() + n * 1000).toISOString(),
      ...extra,
    }),
  );

const stopOf = (text: string) =>
  screen
    .getByText(text)
    .closest("[data-message]")!
    .querySelector<HTMLElement>("[data-nav-id]")!;

describe("the keyboard in the messages", () => {
  it("moves to the shared avatar and back to the originating message", async () => {
    const { user, server } = await enter();
    say(server, BOB, "first");
    say(server, BOB, "second");
    const first = stopOf("first");
    const second = stopOf("second");
    const avatar = first
      .closest("li")!
      .querySelector<HTMLButtonElement>("[data-message-avatar] button")!;

    first.focus();
    await user.keyboard("{ArrowLeft}");
    expect(avatar).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(first).toHaveFocus();

    await user.keyboard("{ArrowLeft}{ArrowDown}");
    expect(second).toHaveFocus();
    await user.keyboard("{ArrowLeft}{Escape}");
    expect(second).toHaveFocus();
  });

  it("walks left and right through what can be done with a message, in the order it is shown, and back", async () => {
    const { user, server } = await enter();
    say(server, BOB, "from bob", {
      reactions: [
        { emoji: "🔥", users: [{ guestId: "guest-carol", nickname: "Carol" }] },
      ],
    });
    stopOf("from bob").focus();

    const seen: (string | null)[] = [];
    for (let i = 0; i < 10; i++) {
      await user.keyboard("{ArrowRight}");
      const here = document.activeElement as HTMLElement;
      seen.push(here.getAttribute("aria-label"));
    }

    expect(seen.slice(0, 8)).toEqual([
      "React with 👍",
      "React with ❤️",
      "React with 😆",
      "React with 😮",
      "Add reaction",
      "Reply",
      "Report",
      "Actions for Bob",
    ]);
    // Then the reactions under the message, and no further.
    expect(seen[8]).toContain("🔥");
    expect(seen[9]).toBe(seen[8]);

    for (let i = 0; i < 9; i++) await user.keyboard("{ArrowLeft}");
    expect(stopOf("from bob")).toHaveFocus();
  });

  it("changes message with up and down, from the message or from any of its actions", async () => {
    const { user, server } = await enter();
    say(server, BOB, "first");
    say(server, BOB, "second");

    stopOf("second").focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(
      screen.getAllByRole("button", { name: "React with ❤️" })[1],
    ).toHaveFocus();

    await user.keyboard("{ArrowUp}");
    expect(stopOf("first")).toHaveFocus();

    await user.keyboard("{ArrowRight}{ArrowDown}");
    expect(stopOf("second")).toHaveFocus();
  });

  it("remembers the message when focus leaves one of its actions", async () => {
    const { user, server } = await enter();
    say(server, BOB, "first");
    say(server, BOB, "second");
    const first = stopOf("first");
    const action = within(
      first.closest("[data-message]")!.parentElement!,
    ).getByRole("button", { name: "React with 👍", hidden: true });

    action.focus();
    await user.tab();
    expect(first).toHaveAttribute("tabindex", "0");
    await user.tab({ shift: true });
    expect(first).toHaveFocus();
  });

  it("goes back to the message with Escape, or with left from the first action", async () => {
    const { user, server } = await enter();
    say(server, BOB, "from bob");
    stopOf("from bob").focus();

    await user.keyboard("{ArrowRight}{ArrowRight}{Escape}");
    expect(stopOf("from bob")).toHaveFocus();

    await user.keyboard("{ArrowRight}{ArrowLeft}");
    expect(stopOf("from bob")).toHaveFocus();
  });

  it("has no actions to enter on the guest's own message", async () => {
    const { user, server } = await enter();
    say(server, ME, "from me");
    const stop = stopOf("from me");
    const message = stop.closest("[data-message]")!;
    stop.focus();

    await user.keyboard("{ArrowRight}{ArrowRight}");

    expect(stop).toHaveFocus();
    expect(message.querySelector(".message-action-controls")).toBeNull();
    expect(message.querySelector("time")).toBeInTheDocument();
  });

  it("opens an action with Space as with Enter, and Escape closes it and returns to its button, then to the message", async () => {
    const { user, server } = await enter();
    say(server, BOB, "from bob");
    stopOf("from bob").focus();

    await user.keyboard("{ArrowRight>7}{ArrowRight}");
    const options = within(screen.getByRole("log")).getByRole(
      ...person.actions("Bob"),
    );
    expect(options).toHaveFocus();
    await user.keyboard(" ");
    expect(await screen.findByRole("menu")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(options).toHaveFocus());

    await user.keyboard("{ArrowLeft}{ArrowLeft}{ArrowLeft}");
    const add = screen.getByRole("button", { name: "Add reaction" });
    expect(add).toHaveFocus();
    await user.keyboard(" ");
    expect(
      await screen.findByRole("dialog", { name: "Add reaction" }),
    ).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(add).toHaveFocus());

    await user.keyboard("{Escape}");
    expect(stopOf("from bob")).toHaveFocus();
  });

  it("does not choose the person with Space or Enter on the message: that is what their name is for", async () => {
    const { user, server } = await enter();
    say(server, BOB, "from bob");
    stopOf("from bob").focus();

    await user.keyboard(" {Enter}");

    expect(screen.queryByText(/^Private: /)).toBeNull();
  });

  it("goes from the message box back to the messages with Escape", async () => {
    const { user, server } = await enter();
    say(server, BOB, "from bob");

    await user.click(screen.getByRole(...chat.messageBox()));
    await user.keyboard("{Escape}");

    expect(stopOf("from bob")).toHaveFocus();
  });

  it("is one Tab stop for all the messages", async () => {
    const { server } = await enter();
    say(server, BOB, "one");
    say(server, BOB, "two");
    say(server, BOB, "three");

    const tabbable = Array.from(
      screen
        .getByRole("log")
        .querySelectorAll<HTMLElement>("button, [tabindex]"),
    ).filter((element) => element.tabIndex >= 0);

    expect(tabbable).toHaveLength(1);
    expect(tabbable[0]).toBe(stopOf("three"));
  });
});

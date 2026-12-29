import { act, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { editorOf, joinRoom, selectText, setup, stubRooms } from "./test/app";
import { makeFakeServer } from "./test/fakeSocket";
import { publicIdentityTag } from "./identity";
import { chat } from "./test/elements";

beforeEach(() => {
  stubRooms();
});

describe("mentioning somebody with @", () => {
  const BOB = { guestId: "guest-bob", nickname: "Bob", avatar: "male" };
  const BOBBY = { guestId: "guest-bobby", nickname: "Bobby" };
  const ANNE = { guestId: "guest-anne", nickname: "Anne Linde" };
  const CAROL = { guestId: "guest-carol", nickname: "Carol" };

  async function enter(others = [BOB, BOBBY, ANNE, CAROL]) {
    const result = setup(makeFakeServer({ others }));
    await joinRoom(result.user);
    await screen.findByRole("log", { name: "General" });

    const box = await screen.findByRole(...chat.messageBox());
    await waitFor(() => expect(editorOf(box).isInitialized).toBe(true));
    return { ...result, box };
  }

  const list = () =>
    screen.queryByRole("listbox", { name: "People to mention" });
  const names = () =>
    within(list()!)
      .getAllByRole("option")
      .map((option) => option.textContent);
  const highlighted = () =>
    within(list()!)
      .getAllByRole("option")
      .find((option) => option.getAttribute("aria-selected") === "true")
      ?.textContent;

  it("brings up everybody else in the room for an @ that begins the message", async () => {
    const { user, box } = await enter();

    await user.type(box, "@");

    await waitFor(() =>
      expect(names()).toEqual(["Bob", "Bobby", "Anne Linde", "Carol"]),
    );
  });

  it("does not offer the guest themselves", async () => {
    const { user, box } = await enter();

    await user.type(box, "@");

    await waitFor(() => expect(names()).not.toContain("Alice"));
  });

  it("narrows the list as the name is written, and goes away when nobody matches", async () => {
    const { user, box } = await enter();

    await user.type(box, "@bo");
    await waitFor(() => expect(names()).toEqual(["Bob", "Bobby"]));

    await user.type(box, "bb");
    await waitFor(() => expect(names()).toEqual(["Bobby"]));

    await user.type(box, "x");
    expect(list()).toBeNull();
  });

  it("comes after a space and after a line break", async () => {
    const { user, box } = await enter();

    await user.type(box, "hello @");
    await screen.findByRole("listbox", { name: "People to mention" });

    await user.clear(box);
    await user.type(box, "hello{Shift>}{Enter}{/Shift}@ca");
    await waitFor(() => expect(names()).toEqual(["Carol"]));
  });

  it("does not come in the middle of a word, so an email address is left alone", async () => {
    const { user, box } = await enter();

    await user.type(box, "write to ann@");
    expect(list()).toBeNull();

    await user.type(box, "example.com");
    expect(list()).toBeNull();
  });

  it("is not there without an @", async () => {
    const { user, box } = await enter();

    await user.type(box, "hello");

    expect(list()).toBeNull();
  });

  it("puts the chosen name in place of what was written, with a space after it", async () => {
    const { user, box } = await enter();
    await user.type(box, "hi @bo");

    await user.click(within(list()!).getByRole("option", { name: "Bobby" }));

    expect(box).toHaveDraft("hi Bobby ");
    expect(list()).toBeNull();
    expect(box).toHaveFocus();
  });

  it("keeps what follows the cursor", async () => {
    const { user, box } = await enter();
    await user.type(box, "hi @ca there");
    selectText(box, "hi @ca".length);

    await user.click(within(list()!).getByRole("option", { name: "Carol" }));

    // The space after the cursor is the one the name comes with.
    expect(box).toHaveDraft("hi Carol there");
  });

  it("takes a name with a space in it whole", async () => {
    const { user, box } = await enter();
    await user.type(box, "@Anne L");

    await waitFor(() => expect(names()).toEqual(["Anne Linde"]));
    await user.keyboard("{Enter}");

    expect(box).toHaveDraft("Anne Linde ");
  });

  it("does not come back for a name that is already written", async () => {
    const { user, box } = await enter();

    await user.type(box, "@Carol ");

    expect(list()).toBeNull();
  });

  describe("with the keyboard", () => {
    it("highlights the first, and the arrow keys move around, from the last to the first and back", async () => {
      const { user, box } = await enter();
      await user.type(box, "@");
      await waitFor(() => expect(highlighted()).toBe("Bob"));

      await user.keyboard("{ArrowDown}");
      await waitFor(() => expect(highlighted()).toBe("Bobby"));

      await user.keyboard("{ArrowUp}{ArrowUp}");
      await waitFor(() => expect(highlighted()).toBe("Carol"));

      await user.keyboard("{ArrowDown}");
      await waitFor(() => expect(highlighted()).toBe("Bob"));
    });

    it("chooses the highlighted one with Enter, which does not send the message", async () => {
      const { user, server, box } = await enter();
      await user.type(box, "hi @");
      await user.keyboard("{ArrowDown}{Enter}");

      expect(box).toHaveDraft("hi Bobby ");
      expect(server.latest.emittedEvents("message:send")).toEqual([]);
    });

    it("chooses with Tab as well, and leaves the box in focus", async () => {
      const { user, box } = await enter();
      await user.type(box, "@ca");

      await user.keyboard("{Tab}");

      expect(box).toHaveDraft("Carol ");
      expect(box).toHaveFocus();
    });

    it("closes the list with Escape and keeps the box, until another @ is written", async () => {
      const { user, box } = await enter();
      await user.type(box, "@bo");

      await user.keyboard("{Escape}");

      expect(list()).toBeNull();
      expect(box).toHaveFocus();

      await user.type(box, "b");
      expect(list()).toBeNull();

      await user.type(box, " and @");
      await screen.findByRole("listbox", { name: "People to mention" });
    });

    it("sends with Enter when there is no list", async () => {
      const { user, server, box } = await enter();
      await user.type(box, "hi @zzz");

      await user.keyboard("{Enter}");

      expect(server.latest.emittedEvents("message:send")).toEqual([
        { text: "hi @zzz" },
      ]);
    });

    it("starts a new line with Shift+Enter even with the list open", async () => {
      const { user, box } = await enter();
      await user.type(box, "@bo");

      await user.keyboard("{Shift>}{Enter}{/Shift}");

      expect(box).toHaveDraft("@bo\n");
    });
  });

  it("points at the highlighted name for assistive technology, while the box stays a text box", async () => {
    const { user, box } = await enter();
    await user.type(box, "@");
    const suggestions = await screen.findByRole("listbox", {
      name: "People to mention",
    });

    expect(box).toHaveAttribute("aria-controls", suggestions.id);
    expect(box.getAttribute("aria-activedescendant")).toBe(
      within(suggestions).getAllByRole("option")[0].id,
    );

    await user.keyboard("{Escape}");

    expect(box).not.toHaveAttribute("aria-controls");
    expect(box).not.toHaveAttribute("aria-activedescendant");
  });

  it("goes when the box loses the focus", async () => {
    const { user, box } = await enter();
    await user.type(box, "@");

    act(() => box.blur());

    await waitFor(() => expect(list()).toBeNull());

    act(() => box.focus());
    await screen.findByRole("listbox", { name: "People to mention" });
  });

  it("places the list outside the scrolling composer", async () => {
    const { user, box } = await enter();
    await user.type(box, "@");
    const suggestions = await screen.findByRole("listbox", {
      name: "People to mention",
    });
    expect(suggestions.parentElement?.closest(".overflow-y-auto")).toBeNull();
    expect(suggestions.closest("form")).toBe(box.closest("form"));
  });

  it("follows who is in the room", async () => {
    const { user, server, box } = await enter();
    await user.type(box, "@");
    await waitFor(() => expect(names()).toContain("Carol"));

    const { act } = await import("@testing-library/react");
    act(() =>
      server.latest.serverEmit("room:presence", {
        roomSlug: "general",
        members: [{ guestId: "guest-me", nickname: "Alice" }, BOB, BOBBY, ANNE],
      }),
    );

    await waitFor(() => expect(names()).not.toContain("Carol"));
  });

  it("chooses a remaining person if the highlighted person leaves", async () => {
    const { user, server, box } = await enter([BOB, CAROL]);
    await user.type(box, "@");
    await user.keyboard("{ArrowDown}");
    act(() =>
      server.latest.serverEmit("room:presence", {
        roomSlug: "general",
        members: [{ guestId: "guest-me", nickname: "Alice" }, BOB],
      }),
    );
    await waitFor(() => expect(highlighted()).toBe("Bob"));
    expect(box).toHaveAttribute("aria-activedescendant", `${list()!.id}-0`);
    await user.keyboard("{Enter}");
    expect(box).toHaveDraft("Bob ");
  });

  it("is not offered when the room is empty of others", async () => {
    const { user, box } = await enter([]);

    await user.type(box, "@");

    expect(list()).toBeNull();
  });

  it("offers someone who arrives while an @ is being written", async () => {
    const { user, server, box } = await enter([]);
    await user.type(box, "@");
    expect(list()).toBeNull();

    act(() =>
      server.latest.serverEmit("room:presence", {
        roomSlug: "general",
        members: [{ guestId: "guest-me", nickname: "Alice" }, BOB],
      }),
    );
    await waitFor(() => expect(names()).toEqual(["Bob"]));
  });

  describe("once chosen", () => {
    // What the box shows in the colour of a mention.
    const coloured = (box: HTMLElement) =>
      Array.from(box.querySelectorAll<HTMLElement>(".text-indigo-400")).map(
        (part) => part.textContent,
      );

    it("shows the name in colour, without the @", async () => {
      const { user, box } = await enter();

      await user.type(box, "hello @ca");
      await user.keyboard("{Enter}");

      expect(box).toHaveDraft("hello Carol ");
      expect(coloured(box)).toEqual(["Carol"]);
    });

    it("has no colour before somebody is chosen, even for an @ typed out", async () => {
      const { user, box } = await enter();

      await user.type(box, "hello @Carol ");

      expect(coloured(box)).toEqual([]);
    });

    it("is sent with its @, so that everybody sees who was meant", async () => {
      const { user, server, box } = await enter();
      await user.type(box, "hi @ca");
      await user.keyboard("{Enter}");
      await user.type(box, "and @an");
      await user.keyboard("{Enter}");
      await user.type(box, "bye");

      await user.keyboard("{Enter}");

      expect(server.latest.emittedEvents("message:send")).toEqual([
        {
          text: `hi @Carol#${publicIdentityTag(CAROL.guestId)} and @Anne Linde#${publicIdentityTag(ANNE.guestId)} bye`,
        },
      ]);
    });

    it("keeps its colour when words are written before it", async () => {
      const { user, box } = await enter();
      await user.type(box, "hi @ca");
      await user.keyboard("{Enter}");
      selectText(box, 0);

      await user.keyboard("well ");

      expect(box).toHaveDraft("well hi Carol ");
      expect(coloured(box)).toEqual(["Carol"]);
    });

    it("is taken out whole by one Backspace, not letter by letter", async () => {
      const { user, server, box } = await enter();
      await user.type(box, "hi @ca");
      await user.keyboard("{Enter}");
      // Right after the name: "hi " is three places in, the name one, and the paragraph opens one before them.
      act(() => {
        editorOf(box).commands.setTextSelection(5);
      });

      await user.keyboard("{Backspace}");

      expect(box).toHaveDraft("hi  ");
      expect(coloured(box)).toEqual([]);
      await user.keyboard("{Enter}");
      expect(server.latest.emittedEvents("message:send")).toEqual([
        { text: "hi" },
      ]);
    });
    it("is gone when the box is emptied by sending", async () => {
      const { user, box } = await enter();
      await user.type(box, "@ca");
      await user.keyboard("{Enter}");
      await user.keyboard("x{Enter}");

      expect(box).toHaveDraft("");
      expect(coloured(box)).toEqual([]);
    });
  });
});

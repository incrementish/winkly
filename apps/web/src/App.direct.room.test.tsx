import { act, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { focusMessageBox } from "./focusMessageBox";
import { stubRooms, setup, at, message } from "./test/app";
import {
  ME,
  bob,
  carol,
  dm,
  fromMe,
  enter,
  present,
  receive,
  pane,
} from "./test/direct";

beforeEach(() => {
  stubRooms();
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
});
afterEach(() => vi.restoreAllMocks());

describe("direct messages", () => {
  function mobileSidebar() {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
  }

  it("focuses the first control when opening the room members panel", async () => {
    const { user } = await enter();
    await user.click(screen.getByRole("button", { name: "Show room members" }));
    const panel = screen.getByRole("complementary", {
      name: "People in this room",
    });
    expect(
      within(panel).getByRole("button", { name: "Filters" }),
    ).toHaveFocus();
  });

  it("opens the mobile sidebar without autofocus and returns focus on Escape", async () => {
    mobileSidebar();
    const { user } = await enter();
    const toggle = screen.getByRole("button", {
      name: "Show sidebar",
    });
    await user.click(toggle);
    const panel = screen.getByRole("complementary", {
      name: "Chats",
    });
    expect(
      within(panel).getByRole("searchbox", { name: "Search chats" }),
    ).not.toHaveFocus();
    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("complementary", {
        name: "Chats",
      }),
    ).not.toBeInTheDocument();
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    await user.click(toggle);
    await user.click(screen.getByRole("searchbox", { name: "Search chats" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("complementary", { name: "Chats" })).toBeNull();
    expect(toggle).toHaveFocus();
  });

  it("keeps the mobile sidebar open for inside clicks and toggles it from the header", async () => {
    mobileSidebar();
    const { user } = await enter();
    const toggle = screen.getByRole("button", {
      name: "Show sidebar",
    });
    await user.click(toggle);
    const panel = screen.getByRole("complementary", {
      name: "Chats",
    });
    await user.click(
      within(panel).getByRole("searchbox", { name: "Search chats" }),
    );
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("complementary", {
        name: "Chats",
      }),
    ).not.toBeInTheDocument();
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  describe("in the room's own chat", () => {
    const roomLog = () => within(screen.getByRole("log"));

    it("shows a received message marked as direct, without opening the conversation", async () => {
      const { server } = await enter();

      receive(server, dm({ text: "psst" }));

      expect(
        roomLog().getByText("Private message from Bob"),
      ).toBeInTheDocument();
      expect(roomLog().getByText("psst")).toBeInTheDocument();
      expect(pane("Bob")).toBeNull();
    });

    it("shows what the guest wrote to somebody, marked as to them", async () => {
      const { server } = await enter();

      receive(server, fromMe(carol, "hello Carol"));

      expect(
        roomLog().getByText("Private message to Carol"),
      ).toBeInTheDocument();
      expect(roomLog().getByText("hello Carol")).toBeInTheDocument();
    });

    it("narrows room members by name, avatar and moderators", async () => {
      const { user } = await enter();
      await user.click(
        screen.getByRole("button", { name: "Show room members" }),
      );
      const panel = within(
        screen.getByRole("complementary", {
          name: "People in this room",
        }),
      );
      const names = () =>
        panel
          .queryAllByRole("button", { name: /^Message (Bob|Carol|Ada Mod)$/ })
          .map((button) => button.getAttribute("aria-label")!.slice(8));

      expect(names()).toEqual(["Ada Mod", "Bob", "Carol"]);
      await user.click(panel.getByRole("button", { name: "Filters" }));
      await user.click(screen.getByRole("checkbox", { name: "All" }));
      expect(names()).toEqual([]);
      await user.click(screen.getByRole("checkbox", { name: "Female" }));
      expect(names()).toEqual(["Carol"]);
      await user.click(screen.getByRole("checkbox", { name: "Moderators" }));
      expect(names()).toEqual(["Ada Mod", "Carol"]);
      await user.click(screen.getByRole("checkbox", { name: "Female" }));
      await user.click(screen.getByRole("checkbox", { name: "Male" }));
      expect(names()).toEqual(["Ada Mod", "Bob"]);
      await user.click(screen.getByRole("checkbox", { name: "Moderators" }));
      await user.type(
        screen.getByRole("searchbox", { name: "Search people" }),
        "bo",
      );
      expect(names()).toEqual(["Bob"]);
      await user.clear(
        screen.getByRole("searchbox", { name: "Search people" }),
      );
      await user.type(
        screen.getByRole("searchbox", { name: "Search people" }),
        "zzz",
      );
      expect(panel.getAllByText("Nobody matches.")).not.toHaveLength(0);
    });

    it("keeps the selected category as room members leave and return", async () => {
      const { user, server } = await enter([carol]);
      await user.click(
        screen.getByRole("button", { name: "Show room members" }),
      );
      const panel = within(
        screen.getByRole("complementary", {
          name: "People in this room",
        }),
      );
      await user.click(panel.getByRole("button", { name: "Filters" }));
      await user.click(screen.getByRole("checkbox", { name: "All" }));
      const female = screen.getByRole("checkbox", { name: "Female" });
      await user.click(female);
      expect(
        panel.getByRole("button", { name: "Message Carol" }),
      ).toBeVisible();
      present(server, [bob]);
      expect(female).toBeChecked();
      expect(panel.queryByRole("button", { name: "Message Bob" })).toBeNull();
      expect(panel.queryByRole("button", { name: "Message Carol" })).toBeNull();
      present(server, [carol]);
      expect(
        panel.getByRole("button", { name: "Message Carol" }),
      ).toBeVisible();
    });

    it("does not carry pending editor focus into a new page", async () => {
      const previous = await enter();
      let pendingFocus: FrameRequestCallback | undefined;
      const frame = vi
        .spyOn(globalThis, "requestAnimationFrame")
        .mockImplementationOnce((callback) => {
          pendingFocus = callback;
          return 0;
        });
      try {
        focusMessageBox();
      } finally {
        frame.mockRestore();
      }
      expect(pendingFocus).toBeDefined();
      previous.unmount();

      const { server } = setup();
      await screen.findByRole("log", { name: "General" });
      await screen.findByRole("textbox", { name: "Message" });
      act(() =>
        server.latest.serverEmit("message:new", message({ text: "new page" })),
      );
      const row = screen
        .getByText("new page")
        .closest<HTMLElement>("[data-nav-id]")!;
      act(() => row.focus());
      act(() => pendingFocus?.(performance.now()));
      expect(row).toHaveFocus();
    });

    it("makes the chat one tab stop, with the arrow keys moving between every message", async () => {
      const { user, server } = await enter();
      act(() => {
        server.latest.serverEmit(
          "message:new",
          message({
            guestId: ME,
            nickname: "Alice",
            text: "mine",
            sentAt: at(1),
          }),
        );
        server.latest.serverEmit(
          "message:new",
          message({ text: "from Bob", sentAt: at(2) }),
        );
        server.latest.serverEmit(
          "message:new",
          message({
            guestId: carol.guestId,
            nickname: "Carol",
            text: "from Carol",
            sentAt: at(3),
          }),
        );
      });
      const rows = () =>
        Array.from(document.querySelectorAll<HTMLElement>("[data-nav-id]"));

      expect(rows()).toHaveLength(3);
      expect(rows().filter((row) => row.tabIndex === 0)).toEqual([rows()[2]]);

      rows()[2].focus();
      await user.keyboard("{ArrowUp}");
      expect(rows()[1]).toHaveFocus();

      await user.keyboard("{ArrowUp}");
      expect(rows()[0]).toHaveFocus();

      await user.keyboard("{ArrowUp}");
      expect(rows()[0]).toHaveFocus();

      await user.keyboard("{End}");
      expect(rows()[2]).toHaveFocus();

      await user.keyboard("{Home}");
      expect(rows()[0]).toHaveFocus();
    });

    it("returns to the last focused message when the chat is tabbed back into", async () => {
      const { user, server } = await enter();
      act(() => {
        server.latest.serverEmit(
          "message:new",
          message({ text: "older", sentAt: at(1) }),
        );
        server.latest.serverEmit(
          "message:new",
          message({ text: "newest", sentAt: at(2) }),
        );
      });
      const rows = () =>
        Array.from(document.querySelectorAll<HTMLElement>("[data-nav-id]"));

      rows()[1].focus();
      await user.keyboard("{ArrowUp}");
      expect(rows()[0]).toHaveFocus();

      await user.tab();
      act(() => {
        server.latest.serverEmit(
          "message:new",
          message({ text: "arrived later", sentAt: at(3) }),
        );
      });
      await user.tab({ shift: true });

      expect(rows()[0]).toHaveFocus();
    });
  });
});

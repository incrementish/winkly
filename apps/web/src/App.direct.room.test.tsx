import { act, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { focusMessageBox } from "./focusMessageBox";
import { stubRooms, setup, at, message } from "./test/app";
import {
  ME,
  bob,
  carol,
  ada,
  dm,
  fromMe,
  enter,
  present,
  receive,
  pane,
} from "./test/direct";

beforeEach(() => {
  stubRooms();
});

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

  it("opens the mobile sidebar without autofocus and returns focus on Escape", async () => {
    mobileSidebar();
    const { user } = await enter();
    const toggle = screen.getByRole("button", {
      name: "Show sidebar",
    });
    await user.click(toggle);
    const panel = screen.getByRole("complementary", {
      name: "People and direct messages",
    });
    expect(
      within(panel).getByRole("searchbox", { name: "Search people" }),
    ).not.toHaveFocus();
    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("complementary", {
        name: "People and direct messages",
      }),
    ).not.toBeInTheDocument();
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps the mobile sidebar open for inside clicks and toggles it from the header", async () => {
    mobileSidebar();
    const { user } = await enter();
    const toggle = screen.getByRole("button", {
      name: "Show sidebar",
    });
    await user.click(toggle);
    const panel = screen.getByRole("complementary", {
      name: "People and direct messages",
    });
    await user.click(
      within(panel).getByRole("searchbox", { name: "Search people" }),
    );
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("complementary", {
        name: "People and direct messages",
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
        roomLog().getByText("Direct message from Bob"),
      ).toBeInTheDocument();
      expect(roomLog().getByText("psst")).toBeInTheDocument();
      expect(pane("Bob")).toBeNull();
    });

    it("shows what the guest wrote to somebody, marked as to them", async () => {
      const { server } = await enter();

      receive(server, fromMe(carol, "hello Carol"));

      expect(
        roomLog().getByText("Direct message to Carol"),
      ).toBeInTheDocument();
      expect(roomLog().getByText("hello Carol")).toBeInTheDocument();
    });

    it("narrows the people in the panel by name, avatar and moderators", async () => {
      const { user } = await enter();
      const panel = within(
        screen.getByRole("complementary", {
          name: "People and direct messages",
        }),
      );
      const names = () =>
        panel
          .getAllByRole("button")
          .map((button) => button.textContent)
          .filter((name) => ["Bob", "Carol", "Ada Mod"].includes(name ?? ""));

      expect(names()).toEqual(["Bob", "Carol", "Ada Mod"]);

      expect(panel.getByRole("button", { name: "Male" })).toHaveTextContent(
        "1",
      );
      expect(panel.getByRole("button", { name: "Female" })).toHaveTextContent(
        "1",
      );
      expect(
        panel.getByRole("button", { name: "Not specified" }),
      ).toHaveTextContent("1");
      expect(
        panel.getByRole("button", { name: "Moderator" }),
      ).toHaveAccessibleDescription("1");
      const transgender = panel.getByRole("button", { name: "Transgender" });
      expect(transgender).toBeDisabled();
      expect(transgender).toHaveTextContent("");
      await user.click(transgender);
      expect(transgender).toHaveAttribute("aria-pressed", "false");
      expect(names()).toEqual(["Bob", "Carol", "Ada Mod"]);

      await user.click(panel.getByRole("button", { name: "Not specified" }));
      expect(names()).toEqual([]);
      await user.click(panel.getByRole("button", { name: "Moderator" }));
      expect(names()).toEqual(["Ada Mod"]);
      await user.click(panel.getByRole("button", { name: "Not specified" }));
      await user.click(panel.getByRole("button", { name: "Moderator" }));

      await user.click(panel.getByRole("button", { name: "Female" }));
      expect(names()).toEqual(["Carol"]);
      await user.click(panel.getByRole("button", { name: "Moderator" }));
      expect(names()).toEqual(["Carol", "Ada Mod"]);
      await user.click(panel.getByRole("button", { name: "Moderator" }));
      expect(panel.getByRole("button", { name: "Male" })).toHaveTextContent(
        "1",
      );

      await user.click(panel.getByRole("button", { name: "Female" }));
      await user.click(panel.getByRole("button", { name: "Moderator" }));
      expect(names()).toEqual(["Ada Mod"]);

      await user.click(panel.getByRole("button", { name: "Moderator" }));
      await user.type(panel.getByRole("searchbox"), "bo");
      expect(names()).toEqual(["Bob"]);
      expect(panel.getByRole("button", { name: "Female" })).toHaveTextContent(
        "1",
      );

      await user.clear(panel.getByRole("searchbox"));
      await user.type(panel.getByRole("searchbox"), "zzz");
      expect(panel.getAllByText("Nobody matches.")).not.toHaveLength(0);
    });

    it("updates counts and clears unavailable gender and moderator filters as people leave", async () => {
      const { user, server } = await enter([carol]);
      const panel = within(
        screen.getByRole("complementary", {
          name: "People and direct messages",
        }),
      );
      const male = panel.getByRole("button", { name: "Male" });
      const female = panel.getByRole("button", { name: "Female" });
      expect(panel.queryByRole("button", { name: "Moderator" })).toBeNull();
      expect(male).toBeDisabled();
      expect(male).toHaveTextContent("");
      expect(female).toBeEnabled();
      expect(female).toHaveAccessibleDescription("1");

      present(server, [
        bob,
        carol,
        { ...carol, guestId: "guest-carol-2", nickname: "Carol 2" },
      ]);
      expect(male).toBeEnabled();
      expect(male).toHaveTextContent("1");
      expect(female).toHaveTextContent("2");
      await user.click(female);
      expect(female).toHaveAttribute("aria-pressed", "true");

      present(server, [ada]);
      expect(female).toBeDisabled();
      expect(female).toHaveTextContent("");
      expect(female).not.toHaveAttribute("aria-describedby");
      expect(female).toHaveAttribute("aria-pressed", "false");
      expect(
        panel.getByRole("button", { name: "Profile: Ada Mod" }),
      ).toBeInTheDocument();
      await user.click(panel.getByRole("button", { name: "Moderator" }));

      present(server, [bob]);
      expect(panel.queryByRole("button", { name: "Moderator" })).toBeNull();
      expect(
        panel.getByRole("button", { name: "Profile: Bob" }),
      ).toBeInTheDocument();
      present(server, [ada]);
      expect(panel.getByRole("button", { name: "Moderator" })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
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

    it("returns to the newest message when the chat is tabbed back into", async () => {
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
      await user.tab({ shift: true });

      expect(rows()[1]).toHaveFocus();
    });
  });
});

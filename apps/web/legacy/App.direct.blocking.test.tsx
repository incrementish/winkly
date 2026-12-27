import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { stubRooms, setup, joinRoom } from "./test/app";
import {
  bob,
  carol,
  ada,
  dm,
  present,
  enter,
  people,
  threads,
  threadAction,
  receive,
} from "./test/direct";
import { makeFakeServer } from "./test/fakeSocket";
import type { Server } from "./test/direct";

beforeEach(() => {
  stubRooms();
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
});
afterEach(() => vi.restoreAllMocks());

const personEvent = {
  guestId: bob.guestId,
  nickname: "Bob",
  role: "guest",
  avatar: "male",
};

describe("blocking in private messages", () => {
  it("blocks from the conversation list, locks the chat, and unblocks from the chat", async () => {
    const { user, server } = await enter();
    receive(server, dm());

    await threadAction(user, "Bob", "Block Bob");

    await waitFor(() =>
      expect(server.latest.emittedEvents("dm:block")).toEqual([
        { guestId: "guest-bob" },
      ]),
    );
    await user.click(
      screen.getByRole("button", { name: "Blocked & reported" }),
    );
    const blocked = within(screen.getByRole("list", { name: "People" }));
    expect(blocked.getByRole("img", { name: "Blocked" })).toBeVisible();

    await user.click(blocked.getByRole("button", { name: "Message Bob" }));
    expect(
      screen.queryByRole("textbox", { name: "Message to Bob" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Unblock Bob" }));

    await waitFor(() =>
      expect(server.latest.emittedEvents("dm:unblock")).toEqual([
        { guestId: "guest-bob" },
      ]),
    );
    expect(
      screen.getByRole("textbox", { name: "Message to Bob" }),
    ).not.toBeLocked();
  });

  it("hides online notices about a blocked person until unblocked", async () => {
    const { user, server } = await enter();
    receive(server, dm());
    await threadAction(user, "Bob", "Block Bob");
    await user.click(
      screen.getByRole("button", { name: "Blocked & reported" }),
    );
    await user.click(
      within(screen.getByRole("list", { name: "People" })).getByRole("button", {
        name: "Message Bob",
      }),
    );

    present(server, [carol, ada]);
    present(server, [bob, carol, ada]);
    expect(screen.queryByText(/Bob (went offline|is back online)/)).toBeNull();

    await user.click(screen.getByRole("button", { name: "Unblock Bob" }));
    present(server, [carol, ada]);
    present(server, [bob, carol, ada]);
    expect(screen.getAllByText("Bob is back online.").length).toBeGreaterThan(
      0,
    );
  });
  it("tells a new connection who was blocked, since the server forgets", async () => {
    const server = makeFakeServer();
    const { user } = setup(server, [0]);
    await joinRoom(user);
    await screen.findByRole("button", { name: "Account menu: Alice" });
    present(server, [bob]);
    receive(server, dm());
    await threadAction(user, "Bob", "Block Bob");
    await waitFor(() =>
      expect(server.latest.emittedEvents("dm:block")).toHaveLength(1),
    );

    act(() => server.latest.serverEmit("disconnect", "transport close"));
    await waitFor(() => expect(server.createSocket).toHaveBeenCalledTimes(2));

    await waitFor(() =>
      expect(server.latest.emittedEvents("dm:block")).toEqual([
        { guestId: "guest-bob" },
      ]),
    );
  });

  it("does not offer to block a moderator", async () => {
    const { user, server } = await enter();
    receive(
      server,
      dm({
        fromGuestId: ada.guestId,
        fromNickname: "Ada Mod",
        fromRole: "moderator",
      }),
    );

    await user.click(
      threads().getByRole("button", { name: "Actions for Ada Mod" }),
    );

    const menu = within(await screen.findByRole("menu"));
    expect(menu.queryByRole("menuitem", { name: /Block/ })).toBeNull();
  });
});

describe("being blocked in private messages", () => {
  const blockedBy = (server: Server, event: "dm:blocked" | "dm:unblocked") =>
    act(() => server.latest.serverEmit(event, personEvent));

  it("says so, disables writing to them, and undoes it when they unblock", async () => {
    const { user, server } = await enter();
    receive(server, dm());

    blockedBy(server, "dm:blocked");

    expect(screen.getByRole("log").textContent).toContain(
      "Bob has blocked you. Your messages no longer reach them.",
    );
    expect(people().getByRole("button", { name: "Message Bob" })).toBeEnabled();
    await user.click(threads().getByRole("button", { name: "Message Bob" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "You have been blocked by Bob.",
    );
    expect(
      screen.queryByRole("textbox", { name: "Message to Bob" }),
    ).not.toBeInTheDocument();

    blockedBy(server, "dm:unblocked");

    expect(
      screen.getByRole("textbox", { name: "Message to Bob" }),
    ).not.toBeLocked();
  });

  it("learns it from the server's refusal to deliver", async () => {
    const { user, server } = await enter();
    receive(server, dm());
    server.latest.acks["dm:send"] = () => ({
      ok: false,
      error: "blocked_by_recipient",
    });
    await user.click(threads().getByRole("button", { name: "Message Bob" }));

    await user.type(
      screen.getByRole("textbox", { name: "Message to Bob" }),
      "hello",
    );
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(
      await screen.findByText(
        "Bob has blocked you, so your message could not be sent.",
      ),
    ).toBeVisible();
    await waitFor(() =>
      expect(
        screen.queryByRole("textbox", { name: "Message to Bob" }),
      ).not.toBeInTheDocument(),
    );
  });
});

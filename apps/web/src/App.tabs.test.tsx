import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TabCoordinator } from "./activeTab";
import {
  clearSession,
  loadModerator,
  saveModerator,
  saveSession,
} from "./session";
import { App, leaveRoom, stubRooms } from "./test/app";
import { makeFakeServer } from "./test/fakeSocket";

// Another tab of the browser, as far as this one can tell.
function otherTabs(inRoom: boolean) {
  let displace = () => {};
  const coordinator = {
    otherInRoom: vi.fn(async () => inRoom),
    setInRoom: vi.fn(),
    claim: vi.fn(() => {
      inRoom = false;
    }),
    onDisplaced: vi.fn((listener: () => void) => {
      displace = listener;
      return () => {};
    }),
    close: vi.fn(),
  } satisfies TabCoordinator;

  return { coordinator, displace: () => act(() => displace()) };
}

function open(tabs: TabCoordinator, server = makeFakeServer()) {
  const user = userEvent.setup();

  render(<App createSocket={server.createSocket} tabs={tabs} />);

  return { user, server };
}

function stubStaffSession() {
  const backend = globalThis.fetch;
  let started = false;
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      const path = new URL(request.url).pathname;
      if (
        path === "/api/session/start" &&
        request.headers.get("Authorization") === "Bearer admin-token"
      ) {
        started = true;
        return Response.json({
          kind: "moderator",
          nickname: "Ada Mod",
          name: "Ada Mod",
          token: "admin-token",
          expiresAt: Date.now() + 3_600_000,
        });
      }
      if (path === "/api/session/renew" && started)
        return Response.json({
          kind: "moderator",
          nickname: "Ada Mod",
          name: "Ada Mod",
          token: "admin-token",
          expiresAt: Date.now() + 3_600_000,
        });
      if (path === "/api/session/end") {
        started = false;
        return Response.json({ ok: true });
      }
      return backend(input, init);
    },
  );
}

async function joinRoom(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    await screen.findByRole("button", { name: /^Join General/ }),
  );
  await user.click(await screen.findByLabelText("Nickname"));
  await user.paste("Alice");
  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: "Continue" }));
}

beforeEach(() => {
  stubRooms();
});

afterEach(() => {
  window.history.replaceState(null, "", "/");
  clearSession();
  sessionStorage.clear();
});

describe("one room for the whole browser", () => {
  it("says so, and does not join, when another tab is in a room", async () => {
    const { coordinator } = otherTabs(true);
    const { user, server } = open(coordinator);

    await user.click(
      await screen.findByRole("button", { name: /^Join General/ }),
    );

    expect(
      await screen.findByRole("heading", {
        name: "You are already in a chat room",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Nickname")).toBeNull();
    expect(server.createSocket).not.toHaveBeenCalled();
  });

  it("takes the room over from the other tab when asked, and goes on to join", async () => {
    const { coordinator } = otherTabs(true);
    const { user, server } = open(coordinator);

    await user.click(
      await screen.findByRole("button", { name: /^Join General/ }),
    );
    await user.click(
      await screen.findByRole("button", { name: "Use this tab" }),
    );

    expect(coordinator.claim).toHaveBeenCalledTimes(1);
    const nickname = await screen.findByLabelText("Nickname");
    expect(
      screen.queryByText("You are already in a chat room"),
    ).not.toBeInTheDocument();
    await waitFor(() => expect(nickname).toHaveFocus());
    await user.type(nickname, "Alice");
    expect(nickname).toHaveValue("Alice");
    expect(nickname).toHaveFocus();
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(
      await screen.findByRole("region", { name: "General" }),
    ).toBeInTheDocument();
    expect(server.latest.emittedEvents("room:join")).toEqual([
      { slug: "general", includeActivity: true },
    ]);
  });

  it("leaves the notice without joining when it is closed", async () => {
    const { coordinator } = otherTabs(true);
    const { user } = open(coordinator);

    await user.click(
      await screen.findByRole("button", { name: /^Join General/ }),
    );
    await user.click(await screen.findByRole("button", { name: "Close" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("heading", {
          name: "You are already in a chat room",
        }),
      ).toBeNull(),
    );
    expect(coordinator.claim).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /^Join General/ })).toBeVisible();
  });

  it("says when it is in a room, and when it is not", async () => {
    const { coordinator } = otherTabs(false);
    const { user } = open(coordinator);

    await joinRoom(user);
    await screen.findByRole("region", { name: "General" });

    expect(coordinator.setInRoom).toHaveBeenLastCalledWith(true);

    await leaveRoom(user);

    await waitFor(() =>
      expect(coordinator.setInRoom).toHaveBeenLastCalledWith(false),
    );
  });

  it("leaves its room and says why when another tab takes over, and can take it back", async () => {
    const { coordinator, displace } = otherTabs(false);
    const { user, server } = open(coordinator);

    await joinRoom(user);
    await screen.findByRole("region", { name: "General" });

    displace();

    expect(
      await screen.findByRole("heading", {
        name: "You are already in a chat room",
      }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(server.latest.emittedEvents("room:leave")).toHaveLength(1),
    );
    expect(screen.queryByRole("region", { name: "General" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Use this tab" }));

    expect(coordinator.claim).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByRole("region", { name: "General" }),
    ).toBeInTheDocument();
  });

  it("does not join on a reload either, while another tab is in a room", async () => {
    saveSession({ nickname: "Alice" });
    window.history.replaceState(null, "", "/rooms/general");
    const { coordinator } = otherTabs(true);
    const { server } = open(coordinator);

    expect(
      await screen.findByRole("heading", {
        name: "You are already in a chat room",
      }),
    ).toBeInTheDocument();
    expect(server.createSocket).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/");

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Use this tab" }));
    await screen.findByRole("region", { name: "General" });
    expect(server.latest.emittedEvents("room:join")).toEqual([
      { slug: "general", includeActivity: true },
    ]);
  });

  it("asks before restoring a signed-in session in a new lobby tab", async () => {
    saveModerator({ nickname: "Ada Mod", token: "admin-token" });
    stubStaffSession();
    const { coordinator } = otherTabs(true);
    const { user, server } = open(coordinator);

    expect(
      await screen.findByRole("heading", {
        name: "You are already in a chat room",
      }),
    ).toBeInTheDocument();
    expect(server.createSocket).not.toHaveBeenCalled();
    const notice = screen.getByRole("dialog");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(notice).not.toBeInTheDocument());
    expect(server.createSocket).not.toHaveBeenCalled();
    expect(loadModerator()).toMatchObject({ nickname: "Ada Mod" });
    expect(
      screen.getByRole("button", { name: "Account menu: Ada Mod" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Join General/ }));
    await user.click(
      await screen.findByRole("button", { name: "Use this tab" }),
    );
    await screen.findByRole("region", { name: "General" });
    expect(server.createSocket).toHaveBeenCalledTimes(1);
    expect(server.latest.emittedEvents("room:join")).toEqual([
      { slug: "general", includeActivity: true },
    ]);
  });

  it("restores the lobby session when the user chooses to take over", async () => {
    saveModerator({ nickname: "Ada Mod", token: "admin-token" });
    stubStaffSession();
    const { coordinator } = otherTabs(true);
    const { user, server } = open(coordinator);

    await user.click(
      await screen.findByRole("button", { name: "Use this tab" }),
    );
    await screen.findByRole("button", { name: "Account menu: Ada Mod" });
    expect(server.createSocket).toHaveBeenCalledTimes(1);
    expect(server.latest.emittedEvents("room:join")).toEqual([]);
  });

  it("opens a deferred moderator profile after takeover", async () => {
    saveModerator({ nickname: "Ada Mod", token: "admin-token" });
    stubStaffSession();
    const { coordinator } = otherTabs(true);
    const { user, server } = open(coordinator);

    const notice = await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(notice).not.toBeInTheDocument());
    await user.click(
      screen.getByRole("button", { name: "Account menu: Ada Mod" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Your profile" }),
    );
    expect(server.createSocket).not.toHaveBeenCalled();
    await user.click(
      await screen.findByRole("button", { name: "Use this tab" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Ada Mod" }),
    ).toBeVisible();
    expect(server.createSocket).toHaveBeenCalledTimes(1);
  });

  it("does not restore a deferred session after signing out", async () => {
    saveModerator({ nickname: "Ada Mod", token: "admin-token" });
    stubStaffSession();
    const { coordinator } = otherTabs(true);
    const { user, server } = open(coordinator);

    const notice = await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(notice).not.toBeInTheDocument());
    await user.click(
      screen.getByRole("button", { name: "Account menu: Ada Mod" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Sign out" }));
    expect(loadModerator()).toBeNull();

    await user.click(screen.getByRole("button", { name: /^Join General/ }));
    await user.click(
      await screen.findByRole("button", { name: "Use this tab" }),
    );
    expect(await screen.findByLabelText("Nickname")).toBeVisible();
    expect(server.createSocket).not.toHaveBeenCalled();
  });
});

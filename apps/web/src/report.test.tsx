import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { App, openMessageMenu } from "./test/app";
import { makeFakeServer } from "./test/fakeSocket";
import { dm, receive } from "./test/direct";

const ROOMS = [{ id: 1, name: "General", slug: "general", maxMembers: 100 }];
const ME = { guestId: "guest-me", nickname: "Alice" };
const BOB = { guestId: "guest-bob", nickname: "Bob" };

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url, init) => {
      if (String(url).endsWith("/members")) {
        const command = JSON.parse(init.body);
        return Response.json(
          command.action === "person-reports"
            ? {
                kind: "person-reports",
                reports: [],
                nextPage: false,
                now: Date.now(),
              }
            : { kind: "ok", now: Date.now() },
        );
      }
      return { ok: true, json: async () => ROOMS };
    }),
  );
});

const message = (
  id: string,
  from: { guestId: string; nickname: string },
  text: string,
  extra: object = {},
) => ({
  id,
  roomSlug: "general",
  guestId: from.guestId,
  nickname: from.nickname,
  text,
  sentAt: "2026-10-03T12:00:00.000Z",
  ...extra,
});

async function enter(history: unknown[]) {
  const server = makeFakeServer({ others: [BOB] });
  server.acks["room:join"] = () => ({ ok: true, history });
  const user = userEvent.setup();
  render(<App createSocket={server.createSocket} />);
  await user.click(await screen.findByRole("button", { name: "Join General" }));
  await user.type(await screen.findByLabelText("Nickname"), "Alice");
  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("log", { name: "General" });

  return { user, server };
}

const row = (text: string) =>
  within(screen.getByText(text).closest("li") as HTMLElement);

async function openReport(
  user: ReturnType<typeof userEvent.setup>,
  text: string,
) {
  await user.click(
    (await openMessageMenu(user, text)).getByRole("menuitem", {
      name: "Report",
    }),
  );
  return screen.findByRole("dialog", { name: "Report about Bob" });
}

const HIDDEN = "Message hidden after being reported";

describe("reporting a message", () => {
  it("is offered on other people's messages, not on the guest's own", async () => {
    const { user } = await enter([
      message("m1", BOB, "from bob"),
      message("m2", ME, "from me"),
    ]);

    expect(
      (await openMessageMenu(user, "from bob")).getByRole("menuitem", {
        name: "Report",
      }),
    ).toBeInTheDocument();
    expect(
      within(
        screen.getByText("from me").closest("li") as HTMLElement,
      ).queryByRole("button", { name: "Report" }),
    ).toBeNull();
  });

  it("is not offered on a moderator's message", async () => {
    const { user } = await enter([
      message("m1", BOB, "from the mod", { role: "moderator" }),
    ]);
    expect(
      (await openMessageMenu(user, "from the mod")).queryByRole("menuitem", {
        name: "Report",
      }),
    ).toBeNull();
  });

  it("opens the report dialog from the menu and restores keyboard focus", async () => {
    const { user } = await enter([message("m1", BOB, "from bob")]);
    const stop = screen
      .getByText("from bob")
      .closest<HTMLElement>("[data-nav-id]")!;
    const options = row("from bob").getByRole("button", {
      name: "Actions for Bob",
    });
    stop.focus();
    await user.keyboard(
      "{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}",
    );
    expect(options).toHaveFocus();
    await user.keyboard("{Enter}");
    await screen.findByRole("menu");
    await user.keyboard("{End}{Enter}");
    const report = await screen.findByRole("dialog", {
      name: "Report about Bob",
    });
    expect(report).toBeVisible();
    await waitFor(() =>
      expect(report.contains(document.activeElement)).toBe(true),
    );
    expect(screen.queryByRole("menu")).toBeNull();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(options).toHaveFocus());
  });

  it("opens the report dialog with the context-menu key", async () => {
    const { user } = await enter([message("m1", BOB, "from bob")]);
    const stop = screen
      .getByText("from bob")
      .closest<HTMLElement>("[data-nav-id]")!;
    stop.focus();
    await user.keyboard("{ContextMenu}");
    expect(
      await screen.findByRole("dialog", { name: "Report about Bob" }),
    ).toBeVisible();
    expect(screen.queryByRole("menu")).toBeNull();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(stop).toHaveFocus());
  });

  it("asks why, and sends optional details with the message reference, never client-supplied evidence", async () => {
    const { user, server } = await enter([message("m1", BOB, "rude words")]);

    const dialog = await openReport(user, "rude words");
    expect(dialog).toHaveAccessibleName("Report about Bob");
    expect(
      within(dialog).getByRole("checkbox", { name: "rude words" }),
    ).toBeChecked();
    expect(dialog).not.toHaveTextContent("wrote this");
    expect(dialog).not.toHaveTextContent(
      "The reported message is included automatically.",
    );
    expect(
      within(dialog).getByRole("radio", { name: "Something else" }),
    ).toBeChecked();

    await user.click(within(dialog).getByRole("radio", { name: "Spam" }));
    await user.keyboard("{ArrowDown}");
    expect(
      within(dialog).getByRole("radio", { name: "Harassment or hate" }),
    ).toBeChecked();
    await user.keyboard("{ArrowUp}");
    expect(within(dialog).getByRole("radio", { name: "Spam" })).toBeChecked();
    await user.type(
      within(dialog).getByRole("textbox", {
        name: "Additional details (optional)",
      }),
      "Repeated unwanted messages.",
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Report and block" }),
    );

    expect(server.latest.emittedEvents("message:report")).toEqual([
      {
        messageIds: ["m1"],
        key: expect.any(String),
        reason: "spam",
        note: "Repeated unwanted messages.",
      },
    ]);
  });

  it("keeps a personally reported message visible and opens its details instead of reporting it again", async () => {
    const { user, server } = await enter([
      message("m1", BOB, "rude words"),
      message("m2", BOB, "fine words"),
    ]);

    const dialog = await openReport(user, "fine words");
    expect(within(dialog).getByText("fine words")).toBeVisible();
    expect(
      within(dialog).getByRole("checkbox", { name: "rude words" }),
    ).not.toBeChecked();
    expect(
      within(dialog).getByRole("checkbox", { name: "fine words" }),
    ).toBeChecked();
    await user.click(within(dialog).getByRole("radio", { name: "Spam" }));
    await user.type(
      within(dialog).getByRole("textbox", {
        name: "Additional details (optional)",
      }),
      "Repeated message.",
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Report and block" }),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByText(HIDDEN)).toBeNull();
    expect(
      within(screen.getByRole("log")).getByText("fine words"),
    ).toBeVisible();
    expect(
      row("fine words").getByRole("button", {
        name: "Reported",
      }),
    ).toBeVisible();
    expect(
      row("fine words")
        .getByRole("button", { name: "Reported" })
        .closest("[data-message]"),
    ).toBeNull();
    expect(row("fine words").getByText("Blocked").parentElement).toHaveClass(
      "text-red-300",
    );
    expect(
      row("fine words").getByRole("button", { name: "Reported" }),
    ).toHaveClass("text-amber-300");
    expect(
      screen.getByRole("log").querySelector("[data-message-reported]"),
    ).toBeNull();
    await user.click(
      row("fine words").getByRole("button", { name: "Reported" }),
    );
    const badgeDetails = await screen.findByRole("dialog", {
      name: "Report about Bob",
    });
    expect(badgeDetails).toHaveTextContent("fine words");
    expect(badgeDetails).toHaveTextContent("Repeated message.");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(badgeDetails).not.toBeInTheDocument());
    await user.click(
      within(screen.getByRole("log")).getAllByRole("button", {
        name: "Profile: Bob",
      })[0]!,
    );
    const profile = await screen.findByRole("dialog", {
      name: "Profile: Bob",
    });
    expect(within(profile).getByText("Blocked")).toBeVisible();
    await user.click(within(profile).getByRole("button", { name: "Reported" }));
    const profileDetails = await screen.findByRole("dialog", {
      name: "Report about Bob",
    });
    expect(profileDetails).toHaveTextContent("Repeated message.");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(profileDetails).not.toBeInTheDocument());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(profile).not.toBeInTheDocument());
    expect(
      within(screen.getByRole("log")).getByText("rude words"),
    ).toBeInTheDocument();
    const menu = await openMessageMenu(user, "fine words");
    expect(menu.queryByRole("menuitem", { name: "Report" })).toBeNull();
    await user.click(menu.getByRole("menuitem", { name: "View report" }));
    const details = await screen.findByRole("dialog", {
      name: "Report about Bob",
    });
    expect(within(details).getByText("fine words")).toBeVisible();
    expect(within(details).getByText("Repeated message.")).toBeVisible();
    expect(details).toHaveTextContent("Reported for: Spam");
    expect(within(details).queryByRole("radio")).toBeNull();
    expect(server.latest.emittedEvents("message:report")).toHaveLength(1);
    expect(server.latest.emittedEvents("dm:block")).toEqual([
      { guestId: BOB.guestId },
    ]);
  });

  it("restores your report from room history without changing the message or leaking into another message", async () => {
    const report = {
      reason: "harassment",
      note: "My explanation.",
      reportedAt: "2026-10-03T12:05:00.000Z",
    };
    const { user, server } = await enter([
      message("m1", BOB, "reported words", { report }),
      message("m2", BOB, "ordinary words"),
    ]);
    act(() =>
      server.latest.serverEmit(
        "message:new",
        message("m1", BOB, "reported words"),
      ),
    );
    const menu = await openMessageMenu(user, "reported words");
    await user.click(menu.getByRole("menuitem", { name: "View report" }));
    const details = await screen.findByRole("dialog", {
      name: "Report about Bob",
    });
    expect(details).toHaveTextContent("My explanation.");
    expect(details).toHaveTextContent("reported words");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(
      (await openMessageMenu(user, "ordinary words")).getByRole("menuitem", {
        name: "View report",
      }),
    ).toBeVisible();
    expect(server.latest.emittedEvents("message:report")).toHaveLength(0);
  });

  it("can be cancelled without sending anything", async () => {
    const { user, server } = await enter([message("m1", BOB, "rude words")]);

    const dialog = await openReport(user, "rude words");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(
      within(screen.getByRole("log", { hidden: true })).getByText("rude words"),
    ).toBeInTheDocument();
    expect(server.latest.emittedEvents("message:report")).toEqual([]);
  });

  it("does not submit the report when blocking fails and shows the failure", async () => {
    const { user, server } = await enter([
      message("m1", BOB, "reported words"),
    ]);
    server.latest.acks["dm:block"] = () => ({
      ok: false,
      error: "too_many_blocked",
    });
    const dialog = await openReport(user, "reported words");
    await user.click(
      within(dialog).getByRole("button", { name: "Report and block" }),
    );
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "You have blocked as many people as you can.",
    );
    expect(server.latest.emittedEvents("message:report")).toHaveLength(0);
    expect(
      within(
        within(screen.getByRole("log", { hidden: true }))
          .getByText("reported words")
          .closest("li")!,
      ).queryByRole("button", {
        name: "Reported",
        hidden: true,
      }),
    ).toBeNull();
  });

  it("keeps an offline reported sender in the blocked sidebar", async () => {
    const { user, server } = await enter([message("m1", BOB, "offline words")]);
    act(() =>
      server.latest.serverEmit("room:presence", {
        roomSlug: "general",
        members: [ME],
      }),
    );
    const dialog = await openReport(user, "offline words");
    await user.click(
      within(dialog).getByRole("button", { name: "Report and block" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(
      within(screen.getByRole("list", { name: "People" })).queryByRole(
        "button",
        { name: "Message Bob" },
      ),
    ).toBeNull();
    await user.click(
      screen.getByRole("button", { name: "Blocked & reported" }),
    );
    const person = (
      await screen.findByRole("button", { name: "Message Bob" })
    ).closest("li")!;
    expect(within(person).getByTitle("Blocked")).toBeVisible();
    expect(
      row("offline words").getByRole("button", {
        name: "Reported",
      }),
    ).toBeVisible();
  });

  it("keeps the dialog and the message, and says why, when the report fails", async () => {
    const { user, server } = await enter([message("m1", BOB, "rude words")]);
    server.sockets[0].acks["message:report"] = () => ({
      ok: false,
      error: "message_not_found",
    });

    const dialog = await openReport(user, "rude words");
    await user.click(
      within(dialog).getByRole("button", { name: "Report and block" }),
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "That message is no longer available.",
    );
    expect(
      within(screen.getByRole("log", { hidden: true })).getByText("rude words"),
    ).toBeInTheDocument();
    expect(screen.queryByText(HIDDEN)).toBeNull();
  });

  it("says how long to wait when reporting too often", async () => {
    const { user, server } = await enter([message("m1", BOB, "rude words")]);
    server.sockets[0].acks["message:report"] = () => ({
      ok: false,
      error: "rate_limited",
      retryAfterMs: 12_000,
    });

    const dialog = await openReport(user, "rude words");
    await user.click(
      within(dialog).getByRole("button", { name: "Report and block" }),
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "You can send again in 12 s",
    );
  });

  it("reports multiple messages from one person with one reference-only submission", async () => {
    const { user, server } = await enter([
      message("m1", BOB, "First unwanted message"),
      message("m2", BOB, "Second unwanted message"),
      message("m3", ME, "My reply"),
      message(
        "m4",
        { guestId: "guest-clare", nickname: "Clare" },
        "Another person's message",
      ),
    ]);
    const dialog = await openReport(user, "First unwanted message");
    expect(
      within(dialog).getByRole("checkbox", { name: "First unwanted message" }),
    ).toBeChecked();
    expect(within(dialog).getAllByRole("checkbox")).toHaveLength(2);
    await user.click(
      within(dialog).getByRole("checkbox", { name: "Second unwanted message" }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Report and block" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const payload = server.latest.emittedEvents("message:report")[0];
    expect(payload).toEqual({
      messageIds: ["m1", "m2"],
      key: expect.any(String),
      reason: "other",
    });
    const calls = vi
      .mocked(fetch)
      .mock.calls.filter(([url]) => String(url).endsWith("/members"));
    const commands = calls.map(([, init]) => JSON.parse(String(init?.body)));
    expect(
      commands.find((command) => command.action === "report-person"),
    ).toEqual({
      action: "report-person",
      target: BOB.guestId,
      key: expect.any(String),
      reason: "other",
      messages: [
        { kind: "room", roomSlug: "general", key: "m1" },
        { kind: "room", roomSlug: "general", key: "m2" },
      ],
    });
    expect(screen.getByRole("log")).toHaveTextContent("First unwanted message");
    const sidebar = screen.getByRole("list", { name: "People" });
    expect(within(sidebar).queryByTitle("You reported this person")).toBeNull();
    await user.click(
      screen.getByRole("button", { name: "Blocked & reported" }),
    );
    expect(
      within(sidebar).getByTitle("You reported this person"),
    ).toBeVisible();
  });

  it("opens the existing person report and adds another message without offering a second person report", async () => {
    const { user, server } = await enter([
      message("m1", BOB, "Previously reported", {
        report: {
          reason: "spam",
          note: "My first report",
          reportedAt: "2026-10-03T12:05:00.000Z",
        },
      }),
      message("m2", BOB, "Another unwanted message"),
    ]);
    const menu = await openMessageMenu(user, "Another unwanted message");
    expect(
      menu
        .getAllByRole("menuitem")
        .filter((item) => /report/i.test(item.textContent ?? "")),
    ).toHaveLength(1);
    await user.click(menu.getByRole("menuitem", { name: "View report" }));
    let dialog = await screen.findByRole("dialog", {
      name: "Report about Bob",
    });
    expect(dialog).toHaveTextContent("My first report");
    expect(within(dialog).queryByRole("radio")).toBeNull();
    await user.click(
      within(dialog).getByRole("button", { name: "Add more messages" }),
    );
    dialog = await screen.findByRole("dialog", { name: "Report about Bob" });
    expect(
      within(dialog).queryByRole("radio", { name: "The person as a whole" }),
    ).toBeNull();
    expect(
      within(dialog).getByRole("checkbox", { name: "Previously reported" }),
    ).toBeDisabled();
    expect(
      within(dialog).getByRole("checkbox", {
        name: "Another unwanted message",
      }),
    ).toBeChecked();
    await user.click(
      within(dialog).getByRole("button", { name: "Report and block" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(server.latest.emittedEvents("message:report")).toEqual([
      { messageIds: ["m2"], key: expect.any(String), reason: "other" },
    ]);
  });

  it("can report the whole person from their sidebar menu without submitting a message", async () => {
    const { user, server } = await enter([message("m1", BOB, "From Bob")]);
    const sidebar = screen.getByRole("list", { name: "People" });
    await user.click(
      within(sidebar).getByRole("button", { name: "Actions for Bob" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Report" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Report about Bob",
    });
    expect(
      within(dialog).getByRole("radio", { name: "The person as a whole" }),
    ).toBeChecked();
    await user.click(
      within(dialog).getByRole("button", { name: "Report and block" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(server.latest.emittedEvents("message:report")).toHaveLength(0);
    expect(server.latest.emittedEvents("dm:block")).toEqual([
      { guestId: BOB.guestId },
    ]);
  });

  it("allows twenty selected messages but not a twenty-first", async () => {
    const { user, server } = await enter(
      Array.from({ length: 21 }, (_, index) =>
        message(`m${index}`, BOB, `Message number ${index}`),
      ),
    );
    const dialog = await openReport(user, "Message number 0");
    for (let index = 1; index < 20; index++)
      await user.click(
        within(dialog).getByRole("checkbox", {
          name: `Message number ${index}`,
        }),
      );
    expect(
      within(dialog).getByRole("checkbox", { name: "Message number 20" }),
    ).toBeDisabled();
    await user.click(
      within(dialog).getByRole("button", { name: "Report and block" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(server.latest.emittedEvents("message:report")).toEqual([
      {
        messageIds: Array.from({ length: 20 }, (_, index) => `m${index}`),
        key: expect.any(String),
        reason: "other",
      },
    ]);
  });

  it("opens report details from a locked live chat and withdraws before unblocking it", async () => {
    const { user, server } = await enter([
      message("m1", BOB, "Unwanted public message"),
    ]);
    receive(server, dm());
    const report = await openReport(user, "Unwanted public message");
    await user.click(
      within(report).getByRole("button", { name: "Report and block" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(
      screen.getByRole("button", { name: "Blocked & reported" }),
    );
    await user.click(
      within(screen.getByRole("list", { name: "People" })).getByRole("button", {
        name: "Message Bob",
      }),
    );
    const privateLog = await screen.findByRole("log", {
      name: "Private chat with Bob",
    });
    expect(privateLog).toBeVisible();
    expect(within(privateLog).getByText("Blocked")).toBeVisible();
    expect(
      within(privateLog).getByRole("button", { name: "Reported" }),
    ).toBeVisible();
    const footer = document.getElementById("unblock-direct")!;
    expect(footer).toHaveAccessibleName("View report");
    await user.click(footer);
    const details = await screen.findByRole("dialog", {
      name: "Report about Bob",
    });
    await user.click(
      within(details).getByRole("button", { name: "Withdraw report" }),
    );
    await user.click(
      within(details).getByRole("button", { name: "Withdraw and unblock" }),
    );
    await waitFor(() => expect(details).not.toBeInTheDocument());
    expect(server.latest.emittedEvents("dm:unblock")).toEqual([
      { guestId: BOB.guestId },
    ]);
    expect(document.getElementById("unblock-direct")).toBeNull();
  });

  it("retries the same selected batch after moderation hides it and person-report storage fails", async () => {
    const { user, server } = await enter([
      message("m1", BOB, "First moderated message"),
      message("m2", BOB, "Second moderated message"),
    ]);
    const original = vi.mocked(fetch).getMockImplementation()!;
    let fail = true;
    vi.mocked(fetch).mockImplementation((url, init) => {
      if (
        String(url).endsWith("/members") &&
        JSON.parse(String(init?.body)).action === "report-person" &&
        fail
      )
        return Promise.resolve(
          Response.json({ error: "unavailable" }, { status: 503 }),
        );
      return original(url, init);
    });
    server.latest.acks["message:report"] = ({
      messageIds,
    }: {
      messageIds: string[];
    }) => {
      for (const id of messageIds)
        server.latest.serverEmit("message:hidden", { roomSlug: "general", id });
      return { ok: true };
    };
    const dialog = await openReport(user, "First moderated message");
    await user.click(
      within(dialog).getByRole("checkbox", {
        name: "Second moderated message",
      }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Report and block" }),
    );
    expect(await within(dialog).findByRole("alert")).toBeVisible();
    expect(
      within(dialog).getByRole("checkbox", {
        name: "Second moderated message",
      }),
    ).toBeChecked();
    fail = false;
    await user.click(
      within(dialog).getByRole("button", { name: "Report and block" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const submissions = server.latest.emittedEvents("message:report");
    expect(submissions).toHaveLength(2);
    expect(submissions[1]).toEqual(submissions[0]);
    expect(submissions[1]).toMatchObject({ messageIds: ["m1", "m2"] });
    expect(screen.getAllByText(HIDDEN)).toHaveLength(2);
  });
});

describe("a message the server hid", () => {
  it("turns into a placeholder for everybody in the room", async () => {
    const { server } = await enter([message("m1", BOB, "rude words")]);

    act(() =>
      server.latest.serverEmit("message:hidden", {
        roomSlug: "general",
        id: "m1",
      }),
    );

    expect(await screen.findByText(HIDDEN)).toBeInTheDocument();
    expect(screen.queryByText("rude words")).toBeNull();
    expect(screen.queryByRole("button", { name: /^React with/ })).toBeNull();
  });

  it("is shown as a placeholder from the history of a room joined later", async () => {
    await enter([
      {
        id: "m1",
        roomSlug: "general",
        sentAt: "2026-10-03T12:00:00.000Z",
        hidden: true,
      },
      message("m2", BOB, "fine words"),
    ]);

    expect(await screen.findByText(HIDDEN)).toBeInTheDocument();
    expect(screen.queryByText("This user was banned")).toBeNull();
    expect(screen.getByText("fine words")).toBeInTheDocument();
  });

  it("ignores a notice for another room or without a message", async () => {
    const { server } = await enter([message("m1", BOB, "rude words")]);

    act(() => {
      server.latest.serverEmit("message:hidden", {
        roomSlug: "random",
        id: "m1",
      });
      server.latest.serverEmit("message:hidden", { roomSlug: "general" });
      server.latest.serverEmit("message:hidden", "nonsense");
    });

    expect(screen.getByText("rude words")).toBeInTheDocument();
  });

  it("is not turned back into the message by a copy that arrives live", async () => {
    const { server } = await enter([message("m1", BOB, "rude words")]);

    act(() => {
      server.latest.serverEmit("message:hidden", {
        roomSlug: "general",
        id: "m1",
      });
      server.latest.serverEmit("message:new", message("m1", BOB, "rude words"));
    });

    expect(screen.queryByText("rude words")).toBeNull();
    expect(await screen.findByText(HIDDEN)).toBeInTheDocument();
  });
});

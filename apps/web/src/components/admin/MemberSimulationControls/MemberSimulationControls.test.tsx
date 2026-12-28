import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import i18n from "../../../i18n";
import { createMemberSimulation } from "../../../memberSimulation";
import {
  MemberFeaturesProvider,
  useMemberFeatures,
} from "../../people/MemberFeatures/MemberFeatures";
import { BackToRoomContext } from "../../chat/ChatHeader/ChatHeader";
import {
  MemberSimulationControls,
  useMemberPresets,
} from "./MemberSimulationControls";

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

describe("test controls", () => {
  it("disables the person selector when no simulated people are available", () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    render(<MemberSimulationControls simulation={simulation} />);
    expect(
      screen.getByRole("button", { name: "Simulated person" }),
    ).toBeDisabled();
  });

  it.each([
    ["All scenarios", 20, 2, 2, 8, 20],
    ["Incoming requests", 2, 2, 0, 0, 0],
    ["Outgoing requests", 2, 0, 2, 0, 0],
    ["Accepted chats", 3, 0, 0, 3, 0],
    ["Blocked & reported people", 8, 0, 0, 2, 0],
    ["Room messages", 3, 0, 0, 0, 3],
  ] as const)(
    "sets up %s without changing existing conversations",
    async (label, people, incoming, outgoing, accepted, roomMessages) => {
      const simulation = createMemberSimulation(
        { guestId: "admin", nickname: "Admin" },
        "Demo",
      );
      const existing = {
        guestId: "fake-existing",
        nickname: "Existing",
        role: "member" as const,
      };
      simulation.setPeople([existing]);
      const target = simulation.targetFor(existing.guestId)!;
      await simulation.request({
        action: "introduction",
        target,
        text: "Existing request",
      });
      const add = vi.fn(
        async (
          ids: string[],
          _roomMessages: string[],
          _ownRoomMessages: string[],
        ) => {
          simulation.setPeople([
            existing,
            ...ids.map((guestId, index) => ({
              guestId,
              nickname: `Person ${index}`,
              role: "member" as const,
            })),
          ]);
          return { ok: true as const };
        },
      );
      function Controls() {
        const presets = useMemberPresets(simulation, add, () => {});
        return (
          <MemberSimulationControls simulation={simulation} presets={presets} />
        );
      }
      render(<Controls />);
      await userEvent
        .setup()
        .click(screen.getByRole("button", { name: label }));
      await screen.findByText("Scenario ready.");
      expect(add).toHaveBeenCalledOnce();
      expect(add.mock.calls[0][0]).toHaveLength(people);
      expect(add.mock.calls[0][1]).toHaveLength(roomMessages);
      expect(add.mock.calls[0][2]).toHaveLength(
        label === "All scenarios" ? 2 : 0,
      );
      expect(new Set(add.mock.calls[0][0]).size).toBe(people);
      const chats = await simulation.request({
        action: "private-chats",
        page: 1,
      });
      if (chats.kind !== "private-chats") throw new Error("Expected chats");
      const seeded = chats.chats.filter((chat) => chat.profile.id !== target);
      expect(
        seeded.filter((chat) => chat.profile.contact === "incoming"),
      ).toHaveLength(incoming);
      expect(
        seeded.filter((chat) => chat.profile.pendingIntroduction !== null),
      ).toHaveLength(outgoing);
      expect(
        seeded.filter((chat) => chat.profile.contact === "accepted"),
      ).toHaveLength(accepted);
      if (accepted) {
        for (const chat of seeded.filter(
          (entry) => entry.profile.contact === "accepted",
        )) {
          const conversation = await simulation.request({
            action: "conversation",
            target: chat.profile.id,
            page: 1,
          });
          if (conversation.kind !== "conversation" || !conversation.request)
            throw new Error("Expected an accepted request");
          const { request, messages } = conversation;
          expect(request.acceptedAt).not.toBeNull();
          expect(messages[0].key).toBe(request.messageKey);
          expect(Date.parse(request.sentAt)).toBeLessThan(
            Date.parse(request.acceptedAt!),
          );
          if (messages[1])
            expect(Date.parse(request.acceptedAt!)).toBeLessThan(
              Date.parse(messages[1].sentAt),
            );
          expect(chat.lastMessage?.sentAt).toBe(messages.at(-1)?.sentAt);
          if (!conversation.events?.length)
            expect(chat.lastEvent).toMatchObject({
              event: "accepted",
              sentAt: request.acceptedAt,
            });
        }
        const unread = seeded
          .filter((chat) => chat.profile.contact === "accepted")
          .map((chat) => chat.unread ?? 0)
          .filter((count) => count > 0)
          .sort((a, b) => a - b);
        expect(unread).toEqual(
          label === "All scenarios"
            ? [1, 6]
            : label === "Accepted chats"
              ? [2]
              : [],
        );
      }
      if (label === "All scenarios" || label === "Blocked & reported people") {
        const blocked = await simulation.request({
          action: "blocked",
          page: 1,
        });
        if (blocked.kind !== "blocked")
          throw new Error("Expected blocked people");
        expect(blocked.people).toHaveLength(label === "All scenarios" ? 6 : 5);
        expect(blocked.people.every(({ profile }) => profile.blocked)).toBe(
          true,
        );
        const blockedBy = simulation.targetFor(
          add.mock.calls[0][0][label === "All scenarios" ? 7 : 3],
        )!;
        expect(
          await simulation.request({ action: "profile", target: blockedBy }),
        ).toMatchObject({
          profile: { contact: "unavailable", blocked: false },
        });
      }
      if (label === "All scenarios") {
        for (const [index, guestId] of add.mock.calls[0][0].entries()) {
          const seededTarget = simulation.targetFor(guestId)!;
          const favorite = index === 9 || index === 10;
          const blocked =
            index === 8 || (index >= 11 && index <= 14) || index === 18;
          expect(
            await simulation.request({
              action: "profile",
              target: seededTarget,
            }),
          ).toMatchObject({ profile: { favorite, blocked } });
        }
        const favorites = await simulation.request({
          action: "favorites",
          page: 1,
        });
        if (favorites.kind !== "favorites")
          throw new Error("Expected favorites");
        expect(favorites.people).toHaveLength(2);
        expect(
          favorites.people.filter((profile) => profile.blocked),
        ).toHaveLength(0);
        for (const [index, ownBlocked, blockedBy, events] of [
          [
            15,
            false,
            false,
            [
              { event: "blocked", own: true },
              { event: "unblocked", own: true },
            ],
          ],
          [
            16,
            false,
            false,
            [
              { event: "blocked", own: false },
              { event: "unblocked", own: false },
            ],
          ],
          [
            17,
            false,
            false,
            [
              { event: "blocked", own: true },
              { event: "blocked", own: false },
              { event: "unblocked", own: true },
              { event: "unblocked", own: false },
            ],
          ],
          [
            18,
            true,
            false,
            [
              { event: "blocked", own: true },
              { event: "blocked", own: false },
              { event: "unblocked", own: false },
            ],
          ],
          [
            19,
            false,
            true,
            [
              { event: "blocked", own: true },
              { event: "blocked", own: false },
              { event: "unblocked", own: true },
            ],
          ],
        ] as const) {
          const target = simulation.targetFor(add.mock.calls[0][0][index])!;
          expect(
            await simulation.request({
              action: "conversation",
              target,
              page: 1,
            }),
          ).toMatchObject({
            kind: "conversation",
            profile: {
              blocked: ownBlocked,
              contact: ownBlocked || blockedBy ? "unavailable" : "accepted",
            },
            blockedBy,
            messages: [{ own: true }, { own: true }, { own: false }],
            events,
          });
        }
        const mutualTarget = simulation.targetFor(add.mock.calls[0][0][14])!;
        expect(
          await simulation.request({
            action: "conversation",
            target: mutualTarget,
            page: 1,
          }),
        ).toMatchObject({
          profile: { blocked: true, contact: "unavailable" },
          blockedBy: true,
          messages: [{ own: true }, { own: true }, { own: false }],
          events: [
            { event: "blocked", own: false },
            { event: "blocked", own: true },
          ],
        });
      }
      expect(
        await simulation.request({ action: "profile", target }),
      ).toMatchObject({
        profile: { pendingIntroduction: "Existing request" },
      });
    },
  );

  it("seeds blocks and reports at distinct contact stages with retained evidence and matching unlock behavior", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    const people = Array.from({ length: 8 }, (_, index) => ({
      guestId: `fake-blocked-${index}`,
      nickname: `Scenario ${index + 1}`,
      role: "member" as const,
    }));
    simulation.setPeople(people);
    simulation.applyPreset(
      "blocked",
      people.map((person) => person.guestId),
      "Original request",
      "A chat reply",
    );
    const reports = await simulation.request({
      action: "person-reports",
      page: 1,
    });
    if (reports.kind !== "person-reports") throw new Error("Expected reports");
    expect(reports.reports).toHaveLength(3);
    for (const [
      index,
      ownBlocked,
      blockedBy,
      messageSides,
      evidenceCount,
      restored,
    ] of [
      [0, false, false, [true, true, false, true, false], 0, "accepted"],
      [1, true, false, [], 0, "none"],
      [2, true, false, [], 0, "unavailable"],
      [3, false, true, [], 0, "unavailable"],
      [4, true, false, [], 0, "none"],
      [5, true, false, [], 1, "unavailable"],
      [6, false, false, [true, true, false, true, false], 0, "accepted"],
      [7, true, false, [true, true, false, true, false], 2, "accepted"],
    ] as const) {
      const target = simulation.targetFor(people[index].guestId)!;
      const conversation = await simulation.request({
        action: "conversation",
        target,
        page: 1,
      });
      if (conversation.kind !== "conversation")
        throw new Error("Expected conversation");
      expect(conversation.profile).toMatchObject({
        blocked: ownBlocked,
        contact: ownBlocked || blockedBy ? "unavailable" : "accepted",
      });
      expect(conversation.blockedBy).toBe(blockedBy);
      expect(conversation.messages.map((value) => value.own)).toEqual(
        messageSides,
      );
      expect(
        conversation.events?.map(({ event, own }) => ({ event, own })),
      ).toEqual(
        index === 0
          ? [
              { event: "blocked", own: false },
              { event: "unblocked", own: false },
            ]
          : index === 6
            ? [
                { event: "reported", own: true },
                { event: "report-withdrawn", own: true },
              ]
            : index === 7
              ? [
                  { event: "blocked", own: true },
                  { event: "unblocked", own: true },
                  { event: "reported", own: true },
                ]
              : [
                  {
                    event: index >= 4 ? "reported" : "blocked",
                    own: ownBlocked,
                  },
                ],
      );
      const timeline = [
        ...conversation.messages.map((value) => ({
          sentAt: value.sentAt,
          kind: "message",
        })),
        ...(conversation.events ?? []).map((value) => ({
          sentAt: value.sentAt,
          kind: value.event,
        })),
      ].sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt));
      expect(timeline.map(({ kind }) => kind)).toEqual(
        index === 0
          ? [
              "message",
              "message",
              "message",
              "blocked",
              "unblocked",
              "message",
              "message",
            ]
          : index === 6
            ? [
                "message",
                "message",
                "message",
                "reported",
                "report-withdrawn",
                "message",
                "message",
              ]
            : index === 7
              ? [
                  "message",
                  "message",
                  "message",
                  "blocked",
                  "unblocked",
                  "message",
                  "message",
                  "reported",
                ]
              : [
                  ...messageSides.map(() => "message"),
                  index >= 4 ? "reported" : "blocked",
                ],
      );
      const report = reports.reports.find((value) => value.target === target);
      expect(!!report).toBe(index >= 4 && index !== 6);
      expect(report?.messages ?? []).toHaveLength(evidenceCount);
      for (const evidence of report?.messages ?? []) {
        expect(evidence).toMatchObject({
          kind: "private",
          text: index === 5 ? "Original request" : "A chat reply",
          sentAt: expect.any(String),
        });
      }
      if (report)
        await expect(
          simulation.request({ action: "unblock", target }),
        ).rejects.toThrow("person_report_active");
      if (blockedBy) simulation.trigger("unblock", target, "");
      else if (ownBlocked)
        await simulation.request({
          action: index >= 4 ? "withdraw-person-report" : "unblock",
          target,
        });
      expect(
        await simulation.request({ action: "profile", target }),
      ).toMatchObject({ profile: { blocked: false, contact: restored } });
    }
  });

  it.each([0, 5, 6, 7])(
    "renders the chronological history and report controls for blocked scenario %s",
    async (index) => {
      const simulation = createMemberSimulation(
        { guestId: "admin", nickname: "Admin" },
        "Demo",
      );
      const people = Array.from({ length: 8 }, (_, index) => ({
        guestId: `fake-${index}`,
        nickname: `Scenario ${index + 1}`,
        role: "member" as const,
      }));
      simulation.setPeople(people);
      simulation.applyPreset(
        "blocked",
        people.map((person) => person.guestId),
        "Original request",
        "A chat reply",
      );
      const target = simulation.targetFor(people[index].guestId)!;
      function Chat() {
        const features = useMemberFeatures();
        return (
          <>
            <button onClick={() => features?.openConversation(target)}>
              Open chat
            </button>
            {features?.conversation}
          </>
        );
      }
      render(
        <MemberFeaturesProvider token={null} simulation={simulation} inRoom>
          <Chat />
        </MemberFeaturesProvider>,
      );
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Open chat" }));
      const log = await screen.findByRole("log", {
        name: `Private chat with Scenario ${index + 1}`,
      });
      if (index === 0 || index === 6) {
        const blocked = within(log)
          .getByText(
            index === 0
              ? `You have been blocked by Scenario ${index + 1}.`
              : `You have reported and blocked Scenario ${index + 1}.`,
          )
          .closest("li")!;
        expect(blocked.nextElementSibling).toHaveTextContent(
          index === 0
            ? `Scenario ${index + 1} has unblocked you.`
            : `You have withdrawn your report and unblocked Scenario ${index + 1}.`,
        );
        expect(
          blocked.nextElementSibling?.nextElementSibling,
        ).toHaveTextContent("A chat reply");
        expect(log.lastElementChild).toHaveTextContent("A chat reply");
        expect(
          await screen.findByRole("textbox", { name: "Message" }),
        ).toBeVisible();
        expect(screen.queryByRole("alert")).toBeNull();
        return;
      }
      if (index === 7) {
        expect(log.children[3]).toHaveTextContent(
          "You have blocked Scenario 8.",
        );
        expect(log.children[4]).toHaveTextContent(
          "You have unblocked Scenario 8.",
        );
        expect(log.children[5]).toHaveTextContent("A chat reply");
        expect(log.children[6]).toHaveTextContent("A chat reply");
        expect(log.lastElementChild).toHaveTextContent(
          "You have reported and blocked Scenario 8.",
        );
      }
      const footer = await screen.findByRole("alert");
      expect(
        within(footer).queryByRole("button", { name: "Withdraw report" }),
      ).toBeNull();
      expect(footer).toHaveTextContent(
        `You have reported and blocked Scenario ${index + 1}.`,
      );
      await user.click(
        await within(footer).findByRole("button", { name: "View report" }),
      );
      const report = await screen.findByRole("dialog", {
        name: `Report about Scenario ${index + 1}`,
      });
      expect(
        within(report).getAllByText(
          index === 5 ? "Original request" : "A chat reply",
        ),
      ).toHaveLength(index === 5 ? 1 : 2);
      await user.click(
        within(report).getByRole("button", { name: "Withdraw report" }),
      );
      await user.click(
        within(report).getByRole("button", { name: "Withdraw and unblock" }),
      );
      await waitFor(() => expect(report).not.toBeInTheDocument());
      if (index === 7)
        expect(
          await screen.findByRole("textbox", { name: "Message" }),
        ).toBeVisible();
      else {
        await screen.findByText(
          `You cannot message Scenario ${index + 1} unless they allow it.`,
        );
        expect(screen.queryByRole("textbox", { name: "Message" })).toBeNull();
      }
    },
  );

  it("shows seeded unblocking histories with the correct composer and unlock controls", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    const people = Array.from({ length: 20 }, (_, index) => ({
      guestId: `fake-${index}`,
      nickname: `Scenario ${index + 1}`,
      role: "member" as const,
    }));
    simulation.setPeople(people);
    simulation.applyPreset(
      "all",
      people.map((person) => person.guestId),
      "Original request",
      "A chat reply",
    );
    const reopened = simulation.targetFor(people[17].guestId)!;
    const stillBlocked = simulation.targetFor(people[19].guestId)!;
    function Chats() {
      const features = useMemberFeatures();
      return (
        <>
          <button onClick={() => features?.openConversation(reopened)}>
            Open reopened chat
          </button>
          <button onClick={() => features?.openConversation(stillBlocked)}>
            Open blocked chat
          </button>
          <BackToRoomContext.Provider
            value={() => features?.closeConversation()}
          >
            {features?.conversation}
          </BackToRoomContext.Provider>
        </>
      );
    }
    render(
      <MemberFeaturesProvider token={null} simulation={simulation} inRoom>
        <Chats />
      </MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: "Open reopened chat" }),
    );
    const reopenedLog = await screen.findByRole("log", {
      name: "Private chat with Scenario 18",
    });
    expect(within(reopenedLog).getAllByText("A chat reply")).toHaveLength(2);
    expect(reopenedLog).toHaveTextContent("You have blocked Scenario 18.");
    expect(reopenedLog).toHaveTextContent(
      "You have been blocked by Scenario 18.",
    );
    expect(reopenedLog).toHaveTextContent("You have unblocked Scenario 18.");
    expect(reopenedLog).toHaveTextContent("Scenario 18 has unblocked you.");
    expect(screen.getByRole("textbox", { name: "Message" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Back to room" }));
    await user.click(screen.getByRole("button", { name: "Open blocked chat" }));
    const blockedLog = await screen.findByRole("log", {
      name: "Private chat with Scenario 20",
    });
    expect(within(blockedLog).getAllByText("A chat reply")).toHaveLength(2);
    expect(blockedLog).toHaveTextContent("You have unblocked Scenario 20.");
    expect(screen.queryByRole("textbox", { name: "Message" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Unblock" })).toBeNull();
  });

  it("finishes a preset after closing the tools", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    let finish!: (value: { ok: true }) => void;
    const add = vi.fn(
      (ids: string[]) =>
        new Promise<{ ok: true }>((resolve) => {
          finish = () => {
            simulation.setPeople(
              ids.map((guestId, index) => ({
                guestId,
                nickname: `Person ${index}`,
              })),
            );
            resolve({ ok: true });
          };
        }),
    );
    function Controls() {
      const [shown, setShown] = useState(true);
      const presets = useMemberPresets(simulation, add, () => {});
      return (
        <>
          <button onClick={() => setShown(!shown)}>Toggle tools</button>
          {shown && (
            <MemberSimulationControls
              simulation={simulation}
              presets={presets}
            />
          )}
        </>
      );
    }
    const user = userEvent.setup();
    render(<Controls />);
    await user.click(screen.getByRole("button", { name: "All scenarios" }));
    await user.click(screen.getByRole("button", { name: "Toggle tools" }));
    await act(async () => finish({ ok: true }));
    await user.click(screen.getByRole("button", { name: "Toggle tools" }));
    await waitFor(() =>
      expect(screen.getByText("Scenario ready.")).toBeVisible(),
    );
    expect(await simulation.request({ action: "unread" })).toMatchObject({
      count: 4,
    });
  });

  it("reports a rejected addition without changing the simulation", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    function Controls() {
      const presets = useMemberPresets(
        simulation,
        async () => ({ ok: false, error: "room_full" }),
        () => {},
      );
      return (
        <MemberSimulationControls simulation={simulation} presets={presets} />
      );
    }
    render(<Controls />);
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "All scenarios" }));
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(simulation.people).toHaveLength(0);
    expect(screen.queryByText("Scenario ready.")).toBeNull();
  });

  it("offers a guest and a member the same actions and acts on their private messages", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([
      { guestId: "fake-guest", nickname: "Guesty", role: "guest" },
      { guestId: "fake-member", nickname: "Memberly", role: "member" },
    ]);
    render(<MemberSimulationControls simulation={simulation} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Simulated person" }));
    expect(screen.getByRole("option", { name: "Guesty" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    const action = screen.getByRole("button", { name: "Simulated action" });
    await user.click(action);
    const options = screen.getByRole("listbox");
    expect(within(options).getAllByRole("option").length).toBeGreaterThan(4);
    expect(
      within(options).getByRole("option", {
        name: "Receive a message request",
        selected: true,
      }),
    ).toBeInTheDocument();
    expect(
      within(options).getByRole("option", { name: "Receive a message" }),
    ).toBeInTheDocument();
    await user.keyboard("{Escape}");
    action.focus();
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(action).toHaveTextContent("Accept my message request");
    await user.keyboard("{ArrowUp}{ArrowUp}{Enter}");
    expect(action).toHaveTextContent("Receive a message request");
    expect(simulation.isMember("fake-guest")).toBe(true);
    await user.click(screen.getByRole("button", { name: "Trigger action" }));
    expect(
      await simulation.request({ action: "inbox", page: 1 }),
    ).toMatchObject({ requests: [{ message: { own: false } }] });
  });
});

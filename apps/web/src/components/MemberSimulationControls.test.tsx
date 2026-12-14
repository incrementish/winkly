import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import i18n from "../i18n";
import { createMemberSimulation } from "../memberSimulation";
import { MemberFeaturesProvider, useMemberFeatures } from "./MemberFeatures";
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
    ["All scenarios", 20, 2, 2, 6, 20],
    ["Incoming requests", 2, 2, 0, 0, 0],
    ["Outgoing requests", 2, 0, 2, 0, 0],
    ["Accepted chats", 3, 0, 0, 3, 0],
    ["Blocked people", 2, 0, 0, 0, 0],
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
        expect(
          seeded.filter(
            (chat) =>
              (chat.unread ?? 0) > 0 && chat.profile.contact === "accepted",
          ),
        ).toHaveLength(1);
        expect(
          seeded.find(
            (chat) =>
              chat.profile.contact === "accepted" && (chat.unread ?? 0) > 0,
          )?.unread,
        ).toBe(2);
      }
      if (label === "All scenarios" || label === "Blocked people") {
        const blocked = await simulation.request({
          action: "blocked",
          page: 1,
        });
        if (blocked.kind !== "blocked")
          throw new Error("Expected blocked people");
        expect(blocked.people).toHaveLength(label === "All scenarios" ? 6 : 1);
        expect(blocked.people.every(({ profile }) => profile.blocked)).toBe(
          true,
        );
        const blockedBy = simulation.targetFor(
          add.mock.calls[0][0][label === "All scenarios" ? 7 : 0],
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
          const favorite = index >= 9 && index <= 12;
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
        expect(favorites.people).toHaveLength(4);
        expect(
          favorites.people.filter((profile) => profile.blocked),
        ).toHaveLength(2);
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
          {features?.conversation}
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
    await user.click(screen.getByRole("button", { name: "Back to the room" }));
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

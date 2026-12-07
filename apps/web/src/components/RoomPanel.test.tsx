import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createMemberSimulation } from "../memberSimulation";
import { MemberFeaturesProvider } from "./MemberFeatures";
import { RoomPanel } from "./RoomPanel";

describe("unified people sidebar", () => {
  it("allows opening an existing live chat when the person is blocked and offline", async () => {
    const open = vi.fn();
    const person = {
      guestId: "guest-ada",
      nickname: "Ada",
      role: "guest" as const,
      avatar: "other" as const,
    };
    render(
      <RoomPanel
        members={[]}
        selfGuestId="admin"
        threads={[{ ...person, entries: [], unread: 0, present: false }]}
        onOpen={open}
        onSetMuted={() => {}}
        blockedIds={[person.guestId]}
        blockedByIds={[]}
        onSetBlocked={() => {}}
        onOpenFavorite={() => {}}
      />,
    );
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Message Ada" }));
    expect(open).toHaveBeenCalledWith(expect.objectContaining(person));
  });

  it("shows a live-only blocked person after they leave and allows unblocking", async () => {
    const person = {
      guestId: "guest-ada",
      nickname: "Ada",
      role: "guest" as const,
      avatar: "other" as const,
    };
    const setBlocked = vi.fn(async () => ({ ok: true as const }));
    render(
      <RoomPanel
        members={[]}
        selfGuestId="admin"
        threads={[]}
        onOpen={() => {}}
        onSetMuted={() => {}}
        blockedIds={[person.guestId]}
        blockedPeople={[person]}
        blockedByIds={[]}
        onSetBlocked={setBlocked}
        onOpenFavorite={() => {}}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Blocked" }));
    const list = screen.getByRole("list", { name: "People" });
    await user.click(
      within(list).getByRole("button", { name: "Actions for Ada" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Unblock" }));
    await waitFor(() =>
      expect(setBlocked).toHaveBeenCalledWith("guest-ada", false),
    );
  });

  it("shows a person once across room, chats and favorites, and filters and unblocks them", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    const people = [
      { guestId: "fake-ada", nickname: "Ada", role: "member" as const },
      { guestId: "fake-other", nickname: "Ada", role: "member" as const },
    ];
    simulation.setPeople(people);
    const target = simulation.targetFor("fake-ada")!;
    await simulation.request({ action: "favorite", target });
    await simulation.request({ action: "introduction", target, text: "Hello" });
    render(
      <MemberFeaturesProvider token={null} simulation={simulation}>
        <RoomPanel
          members={people}
          selfGuestId="admin"
          threads={[]}
          onOpen={() => {}}
          onSetMuted={() => {}}
          blockedIds={[]}
          blockedByIds={[]}
          onSetBlocked={() => {}}
          onOpenFavorite={() => {}}
        />
      </MemberFeaturesProvider>,
    );
    const list = screen.getByRole("list", { name: "People" });
    await waitFor(() =>
      expect(within(list).getByText(/Waiting for response/)).toBeVisible(),
    );
    expect(within(list).getAllByTestId("person-row")).toHaveLength(2);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Favorites" }));
    expect(within(list).getAllByTestId("person-row")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Chats" }));
    expect(within(list).getAllByTestId("person-row")).toHaveLength(1);
    await user.click(
      within(list).getByRole("button", { name: /^Actions for Ada/ }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Block" }));
    await user.click(screen.getByRole("button", { name: "Blocked" }));
    await waitFor(() =>
      expect(within(list).getAllByTestId("person-row")).toHaveLength(1),
    );
    await user.click(
      within(list).getByRole("button", { name: /^Actions for Ada/ }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Unblock" }));
    await waitFor(() =>
      expect(within(list).queryByTestId("person-row")).toBeNull(),
    );
  });

  it("reports and blocks a person without sharing a message, and retries failures", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    const people = [
      { guestId: "fake-ada", nickname: "Ada", role: "member" as const },
      {
        guestId: "fake-mod",
        nickname: "Moderator",
        role: "moderator" as const,
      },
    ];
    simulation.setPeople(people);
    const request = simulation.request;
    let fail = true;
    simulation.request = vi.fn(async (command, signal) => {
      if (command.action === "report-person" && fail)
        throw new Error("unavailable");
      return request(command, signal);
    });
    render(
      <MemberFeaturesProvider token={null} simulation={simulation}>
        <RoomPanel
          members={people}
          selfGuestId="admin"
          threads={[]}
          onOpen={() => {}}
          onSetMuted={() => {}}
          blockedIds={[]}
          blockedByIds={[]}
          onSetBlocked={() => {}}
          onOpenFavorite={() => {}}
        />
      </MemberFeaturesProvider>,
    );
    const user = userEvent.setup();
    const list = screen.getByRole("list", { name: "People" });
    const moderator = within(list)
      .getByRole("button", { name: "Profile: Moderator" })
      .closest("li")!;
    expect(
      within(moderator).queryByRole("button", { name: /Actions/ }),
    ).toBeNull();
    await user.click(
      within(list).getByRole("button", { name: "Actions for Ada" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Report person" }));
    const dialog = screen.getByRole("dialog", { name: "Report person" });
    expect(
      within(dialog).queryByText(/reported message is included/i),
    ).toBeNull();
    await user.click(
      within(dialog).getByRole("button", { name: "Report and block" }),
    );
    expect(await within(dialog).findByRole("alert")).toBeVisible();
    fail = false;
    await user.click(
      within(dialog).getByRole("button", { name: "Report and block" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Report person" }),
      ).toBeNull(),
    );
    const calls = vi
      .mocked(simulation.request)
      .mock.calls.filter(([command]) => command.action === "report-person");
    expect(calls).toHaveLength(2);
    expect(calls[0][0]).toEqual(calls[1][0]);
    await user.click(screen.getByRole("button", { name: "Blocked" }));
    await waitFor(() =>
      expect(
        within(list).getByRole("button", { name: "Profile: Ada" }),
      ).toBeVisible(),
    );
  });
});

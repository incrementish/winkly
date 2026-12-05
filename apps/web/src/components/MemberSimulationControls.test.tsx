import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../i18n";
import { createMemberSimulation } from "../memberSimulation";
import { MemberSimulationControls } from "./MemberSimulationControls";

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

describe("test controls", () => {
  it("lets a guest block and unblock the admin through the room's direct messages", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([
      { guestId: "fake-guest", nickname: "Guesty", role: "guest" },
    ]);
    const onGuestBlock = vi.fn();
    render(
      <MemberSimulationControls
        simulation={simulation}
        onGuestBlock={onGuestBlock}
      />,
    );
    const user = userEvent.setup();
    expect(
      screen.getByRole("option", { name: "Guesty (guest)" }),
    ).toBeInTheDocument();
    const action = screen.getByRole("combobox", { name: "Simulated action" });
    expect(
      within(action)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Block me", "Unblock me"]);
    const trigger = screen.getByRole("button", { name: "Trigger action" });
    expect(trigger).toBeEnabled();
    await user.click(trigger);
    expect(onGuestBlock).toHaveBeenLastCalledWith("fake-guest", true);
    await user.selectOptions(action, "unblock");
    await user.click(trigger);
    expect(onGuestBlock).toHaveBeenLastCalledWith("fake-guest", false);
  });

  it("offers a member every action and acts on their private messages", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([
      { guestId: "fake-guest", nickname: "Guesty", role: "guest" },
      { guestId: "fake-member", nickname: "Memberly", role: "member" },
    ]);
    const onGuestBlock = vi.fn();
    render(
      <MemberSimulationControls
        simulation={simulation}
        onGuestBlock={onGuestBlock}
      />,
    );
    const user = userEvent.setup();
    // A member is chosen first, and has every action.
    const action = screen.getByRole("combobox", { name: "Simulated action" });
    expect(within(action).getAllByRole("option").length).toBeGreaterThan(2);
    await user.click(screen.getByRole("button", { name: "Trigger action" }));
    expect(onGuestBlock).not.toHaveBeenCalled();
    expect(
      await simulation.request({ action: "inbox", page: 1 }),
    ).toMatchObject({ requests: [{ message: { own: false } }] });
  });
});

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import i18n from "../i18n";
import { createMemberSimulation } from "../memberSimulation";
import { MemberSimulationControls } from "./MemberSimulationControls";

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

describe("test controls", () => {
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
    expect(screen.getByRole("option", { name: "Guesty" })).toBeInTheDocument();
    const action = screen.getByRole("combobox", { name: "Simulated action" });
    expect(within(action).getAllByRole("option").length).toBeGreaterThan(4);
    expect(
      within(action).getByRole("option", {
        name: "Receive a message request",
        selected: true,
      }),
    ).toBeInTheDocument();
    expect(
      within(action).getByRole("option", { name: "Receive a message" }),
    ).toBeInTheDocument();
    expect(simulation.isMember("fake-guest")).toBe(true);
    await user.click(screen.getByRole("button", { name: "Trigger action" }));
    expect(
      await simulation.request({ action: "inbox", page: 1 }),
    ).toMatchObject({ requests: [{ message: { own: false } }] });
  });
});

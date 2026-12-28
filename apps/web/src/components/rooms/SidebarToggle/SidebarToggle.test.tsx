import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createMemberSimulation } from "../../../memberSimulation";
import { MemberFeaturesProvider } from "../../people/MemberFeatures/MemberFeatures";
import { useMemberFeatures } from "../../people/MemberFeatures/memberFeaturesContext";
import { SidebarToggle } from "./SidebarToggle";

describe("sidebar activity indicator", () => {
  it("combines room and live activity with requests and caps the badge", async () => {
    const simulation = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Demo",
    );
    simulation.setPeople([{ guestId: "fake-ada", nickname: "Ada" }]);
    const target = simulation.people[0].id;
    simulation.trigger("receive-introduction", target, "Hello");
    function MuteControls() {
      const features = useMemberFeatures();
      return (
        <>
          <button onClick={() => features?.setMuted(target, true)}>Mute</button>
          <button onClick={() => features?.setMuted(target, false)}>
            Unmute
          </button>
        </>
      );
    }
    const page = (open: boolean) => (
      <MemberFeaturesProvider token={null} simulation={simulation}>
        <SidebarToggle open={open} unread={2} />
        <MuteControls />
      </MemberFeaturesProvider>
    );
    const { rerender } = render(page(false));
    const toggle = await screen.findByRole("button", {
      name: "Show sidebar, 3 unread messages",
    });
    expect(toggle).toHaveTextContent("3");
    await act(async () => {
      await simulation.request({ action: "accept", target });
      for (let index = 0; index < 6; index += 1)
        simulation.trigger("receive-message", target, `Message ${index}`);
    });
    await waitFor(() =>
      expect(toggle).toHaveAccessibleName(
        "Show sidebar, More than 5 unread messages",
      ),
    );
    expect(toggle).toHaveTextContent("5+");
    fireEvent.click(screen.getByRole("button", { name: "Mute" }));
    await waitFor(() =>
      expect(toggle).toHaveAccessibleName("Show sidebar, 2 unread messages"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Unmute" }));
    await waitFor(() => expect(toggle).toHaveTextContent("5+"));
    await act(async () => simulation.trigger("expire", target, ""));
    expect(await simulation.request({ action: "unread" })).toMatchObject({
      count: 0,
    });
    await waitFor(() => expect(toggle).toHaveTextContent("5+"));
    await act(async () => {
      await simulation.request({ action: "hide-chat", target });
    });
    await waitFor(() =>
      expect(toggle).toHaveAccessibleName("Show sidebar, 2 unread messages"),
    );
    rerender(page(true));
    expect(
      screen.getByRole("button", { name: "Hide sidebar, 2 unread messages" }),
    ).toHaveTextContent("2");
  });
});

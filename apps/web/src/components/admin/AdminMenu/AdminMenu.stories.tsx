import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";
import { AdminMenu } from "./AdminMenu";
import { MemberFeaturesProvider } from "../../people/MemberFeatures/MemberFeatures";
import { createMemberSimulation } from "../../../memberSimulation";
import { AppLayout } from "../../../../components/layout/AppShell/AppShell";
import type { ActionResult } from "../../../chat/useChat";

const onTool = fn(async (): Promise<ActionResult> => ({ ok: true }));

function AdminToolsExample({
  inTestingRoom = false,
}: {
  inTestingRoom?: boolean;
}) {
  const [open, setOpen] = useState(true);
  const [simulation] = useState(() => {
    const value = createMemberSimulation(
      { guestId: "admin", nickname: "Admin" },
      "Simulated profile",
    );
    value.setPeople([
      { guestId: "fake-alice", nickname: "Alice", role: "member" },
      { guestId: "fake-bob", nickname: "Bob", role: "member" },
    ]);
    return value;
  });
  return (
    <AppLayout>
      <div className="h-175 p-4">
        <MemberFeaturesProvider token={null} simulation={simulation}>
          <AdminMenu
            open={open}
            onToggle={() => setOpen(!open)}
            room={{
              id: -1,
              slug: "admin-lab",
              name: "Test lab",
              maxMembers: 100,
              memberCount: 2,
            }}
            roomSlug={inTestingRoom ? "admin-lab" : null}
            crowd={null}
            previewPeople={2}
            queueTest={{ enabled: false, ahead: 0 }}
            actAsModerator={false}
            onTool={onTool}
          />
        </MemberFeaturesProvider>
      </div>
    </AppLayout>
  );
}

const meta = {
  title: "Admin/Testing tools",
  component: AdminToolsExample,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AdminToolsExample>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OutsideTestingRoom: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    const panel = within(page.getByRole("region", { name: "Admin tools" }));
    await userEvent.click(panel.getByRole("button", { name: "Quiet people" }));
    await userEvent.click(
      panel.getByLabelText("Account type for Add a person"),
    );
    const options = page.getByRole("listbox");
    await userEvent.click(
      within(options).getByRole("option", { name: "Members" }),
    );
    await userEvent.click(panel.getByRole("button", { name: "Add a person" }));
    await expect(onTool).toHaveBeenCalledWith("admin:fake:add", {
      slug: "admin-lab",
      role: "member",
    });
    await userEvent.click(
      panel.getByRole("button", { name: "Simulate a person" }),
    );
    await expect(
      panel.getByRole("button", { name: "Simulated action" }),
    ).toBeVisible();
    await userEvent.click(panel.getByLabelText("Simulated person"));
    await userEvent.keyboard("{Escape}");
    await expect(page.queryByRole("listbox")).not.toBeInTheDocument();
    await expect(
      page.getByRole("region", { name: "Admin tools" }),
    ).toBeVisible();
  },
};
export const InsideTestingRoom: Story = { args: { inTestingRoom: true } };

export const NavigationKeepsToolsVisible: Story = {
  play: async ({ canvasElement }) => {
    const document = canvasElement.ownerDocument;
    const root = document.documentElement;
    const panel = within(document.body).getByRole("region", {
      name: "Admin tools",
    });
    const previousRootName = root.style.viewTransitionName;
    const previousCanvasName = canvasElement.style.viewTransitionName;
    const previousBackground = canvasElement.style.backgroundColor;
    root.style.viewTransitionName = "none";
    canvasElement.style.viewTransitionName = "chat-navigation";
    try {
      for (const type of ["chat-navigation", "room-entry"]) {
        const transition = document.startViewTransition({
          types: [type],
          update: () => {
            canvasElement.style.backgroundColor =
              type === "chat-navigation" ? "black" : "white";
          },
        });
        await transition.ready;
        const incoming = getComputedStyle(
          root,
          "::view-transition-new(admin-tools)",
        );
        await expect(incoming.opacity).toBe("1");
        await expect(
          Number.parseFloat(
            getComputedStyle(root, "::view-transition-group(admin-tools)")
              .width,
          ),
        ).toBeGreaterThan(0);
        await expect(incoming.animationName).toBe("none");
        await expect(
          getComputedStyle(root, "::view-transition-old(admin-tools)").display,
        ).toBe("none");
        await transition.finished;
        await expect(
          within(document.body).getByRole("region", { name: "Admin tools" }),
        ).toBe(panel);
      }
    } finally {
      root.style.viewTransitionName = previousRootName;
      canvasElement.style.viewTransitionName = previousCanvasName;
      canvasElement.style.backgroundColor = previousBackground;
    }
  },
};

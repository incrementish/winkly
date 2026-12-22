import { Menu, MenuButton } from "@headlessui/react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { MenuAction } from "../MenuAction/MenuAction";
import { MenuPanel } from "./MenuPanel";

function MenuPanelExample() {
  return (
    <Menu>
      <MenuButton className="rounded-lg border-0 bg-surface-hover px-3 py-2 text-text-primary">
        Open menu
      </MenuButton>
      <MenuPanel>
        <MenuAction>View profile</MenuAction>
        <MenuAction>Mute notifications</MenuAction>
      </MenuPanel>
    </Menu>
  );
}

const meta = {
  title: "UI/Menu panel",
  component: MenuPanelExample,
} satisfies Meta<typeof MenuPanelExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};

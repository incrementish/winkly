import { Menu, MenuButton, MenuItem } from "@headlessui/react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { MenuPanel } from "./MenuPanel";

function MenuPanelExample() {
  return (
    <Menu>
      <MenuButton className="rounded-lg border-0 bg-surface-hover px-3 py-2 text-text-primary">
        Open menu
      </MenuButton>
      <MenuPanel>
        <MenuItem>
          <button type="button">View profile</button>
        </MenuItem>
        <MenuItem>
          <button type="button">Mute notifications</button>
        </MenuItem>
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

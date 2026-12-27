import { Menu, MenuButton } from "@headlessui/react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Star } from "lucide-react";
import { MenuPanel } from "../MenuPanel/MenuPanel";
import { MenuAction } from "./MenuAction";

const meta = {
  title: "UI/Menu action",
  component: MenuAction,
  args: {
    icon: <Star size={18} aria-hidden="true" />,
    children: "Add favorite",
  },
  decorators: [
    (Story) => (
      <Menu>
        <MenuButton className="rounded-lg border-0 bg-surface-hover px-3 py-2 text-text-primary">
          Open menu
        </MenuButton>
        <MenuPanel>
          <Story />
        </MenuPanel>
      </Menu>
    ),
  ],
} satisfies Meta<typeof MenuAction>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};

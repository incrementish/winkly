import type { Meta, StoryObj } from "@storybook/react-vite";
import { MenuItem } from "@headlessui/react";
import { BellOff, MoreHorizontal, Star } from "lucide-react";
import { ActionMenu } from "./ActionMenu";

const meta = {
  title: "UI/Action menu",
  component: ActionMenu,
  args: {
    name: "Maya Jensen",
    content: <MoreHorizontal size={20} aria-hidden="true" />,
    buttonClassName:
      "grid size-10 place-items-center rounded-full border-0 bg-surface-hover text-white",
    children: (
      <>
        <MenuItem>
          <button type="button">
            <Star size={18} aria-hidden="true" />
            Add favorite
          </button>
        </MenuItem>
        <MenuItem>
          <button type="button">
            <BellOff size={18} aria-hidden="true" />
            Turn off notifications
          </button>
        </MenuItem>
      </>
    ),
  },
} satisfies Meta<typeof ActionMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const AlignEnd: Story = { args: { alignEnd: true } };

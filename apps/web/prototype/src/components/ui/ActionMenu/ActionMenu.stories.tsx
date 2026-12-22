import type { Meta, StoryObj } from "@storybook/react-vite";
import { BellOff, MoreHorizontal, Star } from "lucide-react";
import { ActionMenu } from "./ActionMenu";
import { MenuAction } from "../MenuAction/MenuAction";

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
        <MenuAction icon={<Star size={18} aria-hidden="true" />}>
          Add favorite
        </MenuAction>
        <MenuAction icon={<BellOff size={18} aria-hidden="true" />}>
          Turn off notifications
        </MenuAction>
      </>
    ),
  },
} satisfies Meta<typeof ActionMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const AlignEnd: Story = { args: { alignEnd: true } };

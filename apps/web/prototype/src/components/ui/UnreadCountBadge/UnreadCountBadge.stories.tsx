import type { Meta, StoryObj } from "@storybook/react-vite";
import { UnreadCountBadge } from "./UnreadCountBadge";

const meta = {
  title: "UI/Unread count badge",
  component: UnreadCountBadge,
  args: { children: "2" },
} satisfies Meta<typeof UnreadCountBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Count: Story = {};
export const Overflow: Story = { args: { children: "5+" } };

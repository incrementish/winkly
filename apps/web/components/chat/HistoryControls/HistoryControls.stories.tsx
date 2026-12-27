import type { Meta, StoryObj } from "@storybook/react-vite";
import { HistoryControls } from "./HistoryControls";

const meta = {
  title: "Chat/History controls",
  component: HistoryControls,
} satisfies Meta<typeof HistoryControls>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Beginning: Story = { args: { direction: "beginning" } };
export const OlderMessages: Story = {
  args: { direction: "older", remaining: 100, onLoad: () => {} },
};
export const NewerMessages: Story = {
  args: { direction: "newer", remaining: 12, onLoad: () => {} },
};
export const JumpToLatest: Story = {
  args: { direction: "latest", onLoad: () => {} },
};

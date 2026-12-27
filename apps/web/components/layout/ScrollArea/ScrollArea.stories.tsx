import type { Meta, StoryObj } from "@storybook/react-vite";
import { ScrollArea } from "./ScrollArea";

const meta = {
  title: "Layout/Scroll area",
  component: ScrollArea,
  args: {
    className: "h-40 w-64 overflow-auto rounded-lg bg-surface-base p-3",
    children: Array.from({ length: 15 }, (_, index) => (
      <p key={index} className="py-2">
        Conversation item {index + 1}
      </p>
    )),
  },
} satisfies Meta<typeof ScrollArea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Scrollable: Story = {};
export const Native: Story = { args: { enabled: false } };

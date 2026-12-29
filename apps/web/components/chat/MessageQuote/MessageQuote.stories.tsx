import type { Meta, StoryObj } from "@storybook/react-vite";
import { MessageQuote } from "./MessageQuote";

const meta = {
  title: "Chat/Message quote",
  component: MessageQuote,
  args: {
    author: "Maya Jensen",
    avatar: (
      <img
        src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23b3a5cc'/%3E%3Ccircle cx='16' cy='13' r='6' fill='%23f8f3ff'/%3E%3Cpath d='M8 27c1-8 15-8 16 0' fill='%23f8f3ff'/%3E%3C/svg%3E"
        alt=""
      />
    ),
    children: "Hey everyone! How is your day going?",
  },
  decorators: [
    (Story) => (
      <div className="w-72 rounded-message bg-surface-hover p-3">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MessageQuote>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const LongMessage: Story = {
  args: {
    children: "A longer message that should stay on one line and be truncated.",
  },
};

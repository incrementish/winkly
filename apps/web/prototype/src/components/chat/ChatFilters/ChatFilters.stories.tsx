import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ChatFilters, type ChatFilter } from "./ChatFilters";

function ChatFiltersPreview({ initialValue }: { initialValue: ChatFilter }) {
  const [value, setValue] = useState(initialValue);
  return (
    <div className="w-[320px] bg-surface-base">
      <ChatFilters value={value} onChange={setValue} />
    </div>
  );
}

const meta = {
  title: "Chat/Chat filters",
  component: ChatFiltersPreview,
  render: (args) => <ChatFiltersPreview key={args.initialValue} {...args} />,
  args: { initialValue: "All" },
} satisfies Meta<typeof ChatFiltersPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const All: Story = {};
export const Unread: Story = { args: { initialValue: "Unread" } };
export const Blocked: Story = {
  args: { initialValue: "Blocked & reported" },
};

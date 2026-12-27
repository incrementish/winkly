import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ChatFilters, FilterTabs, type ChatFilter } from "./ChatFilters";

function ChatFiltersPreview({ initialValue }: { initialValue: ChatFilter }) {
  const [value, setValue] = useState(initialValue);
  return (
    <div className="w-80 bg-surface-base">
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
export const PeopleCategories: Story = {
  render: function PeopleCategories() {
    const [value, setValue] = useState("all");
    return (
      <div className="w-80 bg-surface-base p-4">
        <FilterTabs
          value={value}
          onChange={setValue}
          label="People categories"
          options={[
            { value: "all", label: "All" },
            { value: "room", label: "In room" },
            { value: "chats", label: "Chats" },
            { value: "favorites", label: "Favorites" },
            { value: "blocked", label: "Blocked & reported" },
          ]}
          inset={false}
          toolbar={false}
        />
      </div>
    );
  },
};

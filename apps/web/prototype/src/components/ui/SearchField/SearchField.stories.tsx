import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { SearchField } from "./SearchField";

function SearchFieldPreview({ initialValue }: { initialValue: string }) {
  const [value, setValue] = useState(initialValue);
  return (
    <div className="w-[320px] bg-surface-base py-4">
      <SearchField label="Search chats" value={value} onChange={setValue} />
    </div>
  );
}

const meta = {
  title: "UI/Search field",
  component: SearchFieldPreview,
  render: (args) => <SearchFieldPreview key={args.initialValue} {...args} />,
  args: { initialValue: "" },
} satisfies Meta<typeof SearchFieldPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const WithQuery: Story = { args: { initialValue: "Maya" } };

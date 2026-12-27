import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { AgeFilter } from "./AgeFilter";

function AgeFilterPreview({
  initialValue,
}: {
  initialValue: [number, number];
}) {
  const [value, setValue] = useState(initialValue);
  return (
    <div className="w-72">
      <AgeFilter value={value} onChange={setValue} />
    </div>
  );
}

const meta = {
  title: "People/Age filter",
  component: AgeFilterPreview,
  render: (args) => (
    <AgeFilterPreview key={args.initialValue.join("-")} {...args} />
  ),
  args: { initialValue: [18, 78] },
} satisfies Meta<typeof AgeFilterPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AllAges: Story = {};
export const NarrowRange: Story = { args: { initialValue: [25, 38] } };

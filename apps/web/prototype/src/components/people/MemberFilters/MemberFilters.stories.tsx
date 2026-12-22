import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  allMemberCategories,
  MemberFilters,
  type MemberCategory,
} from "./MemberFilters";

function MemberFiltersExample({ filtered }: { filtered: boolean }) {
  const [categories, setCategories] = useState<MemberCategory[]>(
    filtered ? ["Woman", "Moderators"] : allMemberCategories,
  );
  const [age, setAge] = useState<[number, number]>(
    filtered ? [25, 45] : [18, 78],
  );
  return (
    <div className="flex justify-end p-6">
      <MemberFilters
        selectedCategories={categories}
        onCategoriesChange={setCategories}
        ageRange={age}
        onAgeRangeChange={setAge}
      />
    </div>
  );
}

const meta = {
  title: "People/Member filters",
  component: MemberFiltersExample,
  args: { filtered: false },
  render: (args) => (
    <MemberFiltersExample key={String(args.filtered)} {...args} />
  ),
} satisfies Meta<typeof MemberFiltersExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const All: Story = {};
export const Filtered: Story = { args: { filtered: true } };

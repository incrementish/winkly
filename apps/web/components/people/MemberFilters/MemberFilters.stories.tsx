import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Transgender } from "lucide-react";
import {
  allMemberCategories,
  MemberFilters,
  type MemberCategory,
} from "./MemberFilters";

function MemberFiltersExample({
  filtered,
  roomLabels = false,
}: {
  filtered: boolean;
  roomLabels?: boolean;
}) {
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
        categoryLabels={
          roomLabels
            ? {
                Woman: "Female",
                Man: "Male",
                "Non-binary": "Transgender",
                Other: "Not specified",
              }
            : undefined
        }
        categoryIcons={roomLabels ? { "Non-binary": Transgender } : undefined}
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
export const RoomLabels: Story = { args: { roomLabels: true } };

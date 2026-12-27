import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ReactionPicker } from "./ReactionPicker";

function ReactionPickerPreview({
  initialSelected,
}: {
  initialSelected: string[];
}) {
  const [selected, setSelected] = useState(initialSelected);
  return (
    <div className="rounded-xl bg-surface-base p-2">
      <ReactionPicker
        tabIndex={0}
        selected={selected}
        onToggle={(emoji) =>
          setSelected((current) =>
            current.includes(emoji)
              ? current.filter((value) => value !== emoji)
              : [...current, emoji],
          )
        }
      />
    </div>
  );
}

const meta = {
  title: "Chat/Reaction picker",
  component: ReactionPickerPreview,
  render: (args) => (
    <ReactionPickerPreview key={args.initialSelected.join("")} {...args} />
  ),
  args: { initialSelected: [] },
} satisfies Meta<typeof ReactionPickerPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Selected: Story = { args: { initialSelected: ["❤️", "👍"] } };

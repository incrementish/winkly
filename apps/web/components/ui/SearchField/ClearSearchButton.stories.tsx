import type { Meta, StoryObj } from "@storybook/react-vite";
import { ClearSearchButton } from "./SearchField";

const meta = {
  title: "UI/Clear search button",
  component: ClearSearchButton,
  args: { label: "Clear search", onClick: () => {} },
  decorators: [
    (Story) => (
      <div className="w-fit rounded-composer bg-surface-search p-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ClearSearchButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const LargerIcon: Story = { args: { iconSize: 20 } };

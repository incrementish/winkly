import type { Meta, StoryObj } from "@storybook/react-vite";

function ColorTokens() {
  return (
    <div className="grid gap-3 bg-surface-canvas p-6 text-text-primary">
      <div className="rounded-lg border border-border-default bg-surface-base p-4">
        surface-base
      </div>
      <div className="rounded-lg border border-border-default bg-surface-raised p-4">
        surface-raised
      </div>
      <div className="rounded-lg bg-surface-hover p-4">surface-hover</div>
      <div className="rounded-lg bg-surface-selected p-4">surface-selected</div>
      <p className="text-text-muted">text-muted</p>
      <p className="text-accent">accent</p>
    </div>
  );
}

const meta = {
  title: "UI/Design tokens",
  component: ColorTokens,
} satisfies Meta<typeof ColorTokens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Colors: Story = {};

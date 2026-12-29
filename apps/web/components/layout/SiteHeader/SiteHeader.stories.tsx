import type { Meta, StoryObj } from "@storybook/react-vite";
import { SiteHeaderBrand, SiteHeaderLayout } from "./SiteHeader";

function HeaderExample({ fullWidth }: { fullWidth: boolean }) {
  return (
    <div className="flex flex-col">
      <SiteHeaderLayout fullWidth={fullWidth}>
        <SiteHeaderBrand onHome={() => {}} />
      </SiteHeaderLayout>
    </div>
  );
}

const meta = {
  title: "Layout/Site header",
  component: HeaderExample,
  parameters: { layout: "fullscreen" },
  args: { fullWidth: true },
} satisfies Meta<typeof HeaderExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const FullWidth: Story = {};
export const Contained: Story = { args: { fullWidth: false } };

import type { Meta, StoryObj } from "@storybook/react-vite";
import { en } from "../../../../../../admin/src/seed/legal/en";
import { LegalPage } from "./LegalPage";

const meta = {
  title: "Layout/Legal page",
  component: LegalPage,
  parameters: { layout: "fullscreen" },
  args: {
    document: en.terms,
    updated: en.updated,
    contactEmail: "support@example.com",
  },
  decorators: [
    (Story) => (
      <div className="app show-chat h-[700px]">
        <div className="conversation-layout">
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof LegalPage>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Terms: Story = {};
export const Privacy: Story = { args: { document: en.privacy } };

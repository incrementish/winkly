import type { Meta, StoryObj } from "@storybook/react-vite";
import { en } from "../../../../../../admin/src/seed/legal/en";
import { LegalPage } from "./LegalPage";
import { AppLayout } from "../AppShell/AppShell";
import { ConversationLayout } from "../Conversation/Conversation";

const meta = {
  title: "Layout/Legal page",
  component: LegalPage,
  parameters: { layout: "fullscreen" },
  args: {
    document: en.terms,
    updated: en.updated,
    contactEmail: "support@example.com",
    onNavigate: () => {},
  },
  decorators: [
    (Story) => (
      <AppLayout>
        <div className="show-chat h-175">
          <ConversationLayout>
            <div>
              <Story />
            </div>
          </ConversationLayout>
        </div>
      </AppLayout>
    ),
  ],
} satisfies Meta<typeof LegalPage>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Terms: Story = {};
export const Privacy: Story = { args: { document: en.privacy } };

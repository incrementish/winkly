import type { Meta, StoryObj } from "@storybook/react-vite";
import { ConversationNotice } from "./ConversationNotice";

const meta = {
  title: "Chat/Conversation notice",
  component: ConversationNotice,
  decorators: [
    (Story) => (
      <div className="w-120 max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ConversationNotice>;

export default meta;
type Story = StoryObj<typeof ConversationNotice>;

export const Incoming: Story = {
  args: { kind: "incoming", name: "Maya", onRespond: () => {} },
};
export const Outgoing: Story = {
  args: { kind: "outgoing", name: "Maya", onRespond: () => {} },
};
export const Declined: Story = {
  args: { kind: "declined", name: "Maya", onRespond: () => {} },
};
export const Blocked: Story = {
  args: {
    kind: "read-only",
    name: "Maya",
    blocked: true,
    reported: false,
    blockedByPerson: false,
    onAction: () => {},
  },
};
export const Reported: Story = {
  args: {
    kind: "read-only",
    name: "Maya",
    blocked: true,
    reported: true,
    blockedByPerson: false,
    onAction: () => {},
  },
};
export const BlockedByPerson: Story = {
  args: {
    kind: "read-only",
    name: "Maya",
    blocked: false,
    reported: false,
    blockedByPerson: true,
    onAction: () => {},
  },
};

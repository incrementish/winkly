import type { Meta, StoryObj } from "@storybook/react-vite";
import { ConversationEvent } from "./ConversationEvent";

const meta = {
  title: "Chat/Conversation event",
  component: ConversationEvent,
  args: {
    name: "Maya Jensen",
    event: { kind: "blocked", sentAt: "Today at 10:32" },
  },
  decorators: [
    (Story) => (
      <div className="w-110 max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ConversationEvent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Blocked: Story = {};
export const Unblocked: Story = {
  args: { event: { kind: "unblocked", sentAt: "Today at 10:32" } },
};
export const LiveEventLabel: Story = {
  args: {
    label: "You have reported and blocked Maya Jensen.",
    timestamp: <time dateTime="2026-01-01T10:32:00Z">Today at 10:32</time>,
    event: { kind: "person-reported", sentAt: "2026-01-01T10:32:00Z" },
  },
};
export const BlockedBy: Story = {
  args: { event: { kind: "blocked-by", sentAt: "Today at 10:32" } },
};
export const UnblockedBy: Story = {
  args: { event: { kind: "unblocked-by", sentAt: "Today at 10:32" } },
};
export const PersonReported: Story = {
  args: {
    event: {
      kind: "person-reported",
      sentAt: "Today at 10:32",
      sourceRoom: "Casual · Lounge",
    },
  },
};
export const MessageReported: Story = {
  args: {
    event: {
      kind: "message-reported",
      sentAt: "Today at 10:32",
      sourceRoom: "Casual · Lounge",
      messageText: "An example of a reported message.",
    },
  },
};
export const PersonReportWithdrawn: Story = {
  args: {
    event: { kind: "person-report-withdrawn", sentAt: "Today at 10:32" },
  },
};
export const MessageReportWithdrawn: Story = {
  args: {
    event: {
      kind: "message-report-withdrawn",
      sentAt: "Today at 10:32",
      messageText: "An example of a reported message.",
    },
  },
};

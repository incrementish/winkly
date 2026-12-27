import type { Meta, StoryObj } from "@storybook/react-vite";
import { Avatar } from "../../people/Avatar/Avatar";
import { ConversationIntro } from "./ConversationIntro";

const portrait =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23b3a5cc'/%3E%3Ccircle cx='16' cy='13' r='6' fill='%23f8f3ff'/%3E%3Cpath d='M5 30c1-8 21-8 22 0' fill='%23f8f3ff'/%3E%3C/svg%3E";

const meta = {
  title: "Chat/Conversation intro",
  component: ConversationIntro,
  args: {
    name: "Casual · Lounge",
    avatar: <Avatar kind="room" color="lavender" theme="casual" />,
    description: "A place for good conversations",
  },
  decorators: [
    (Story) => (
      <div className="w-120 max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ConversationIntro>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Room: Story = {};
export const NewConversation: Story = {
  args: {
    avatar: (
      <Avatar kind="person" color="peach" src={portrait} presence="online" />
    ),
    name: "Maya Jensen",
    description: "Send a message request. You can chat after they accept.",
    detail: true,
  },
};
export const ContactRequest: Story = {
  args: {
    ...NewConversation.args,
    description: "Maya Jensen requested contact · 2 days ago",
    requestMessage: "Hi! It would be lovely to get to know you.",
  },
};
export const PendingIncomingRequest: Story = {
  args: {
    ...ContactRequest.args,
    children: (
      <>
        <button type="button" className="rounded-lg bg-surface-hover px-3 py-2">
          Accept
        </button>
        <button type="button" className="rounded-lg bg-surface-hover px-3 py-2">
          Decline
        </button>
      </>
    ),
  },
};
export const NoMessages: Story = {
  args: {
    ...NewConversation.args,
    description: "You haven't exchanged messages.",
  },
};

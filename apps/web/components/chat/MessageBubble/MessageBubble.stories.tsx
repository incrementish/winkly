import type { Meta, StoryObj } from "@storybook/react-vite";
import { MessageBubble } from "./MessageBubble";
import { MessageQuote } from "../MessageQuote/MessageQuote";

const meta = {
  title: "Chat/Message bubble",
  component: MessageBubble,
  args: { children: "Hey everyone! How is your day going?" },
} satisfies Meta<typeof MessageBubble>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Received: Story = {};
export const Sent: Story = { args: { own: true } };
export const RoomMessage: Story = {
  args: { onOpen: () => {}, label: "Open private chat with Maya" },
};
export const WithQuote: Story = {
  args: {
    children: (
      <>
        <MessageQuote
          author="Maya Jensen"
          avatarSrc="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23b3a5cc'/%3E%3Ccircle cx='16' cy='13' r='6' fill='%23f8f3ff'/%3E%3Cpath d='M5 30c1-8 21-8 22 0' fill='%23f8f3ff'/%3E%3C/svg%3E"
        >
          Hey everyone! How is your day going?
        </MessageQuote>
        Pretty good, thanks!
      </>
    ),
  },
};

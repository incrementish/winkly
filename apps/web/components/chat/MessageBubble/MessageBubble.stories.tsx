import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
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
  args: { onOpen: fn(), label: "Open private chat with Maya" },
  play: async ({ canvas, userEvent, args }) => {
    const message = canvas.getByRole("button");
    message.focus();
    await userEvent.keyboard("{Enter}");
    await expect(args.onOpen).toHaveBeenCalledOnce();
    await userEvent.click(message);
    await expect(args.onOpen).toHaveBeenCalledTimes(2);
  },
};
export const WithQuote: Story = {
  args: {
    children: (
      <>
        <MessageQuote
          author="Maya Jensen"
          avatar={
            <img
              src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23b3a5cc'/%3E%3Ccircle cx='16' cy='13' r='6' fill='%23f8f3ff'/%3E%3Cpath d='M8 27c1-8 15-8 16 0' fill='%23f8f3ff'/%3E%3C/svg%3E"
              alt=""
            />
          }
        >
          Hey everyone! How is your day going?
        </MessageQuote>
        Pretty good, thanks!
      </>
    ),
  },
};

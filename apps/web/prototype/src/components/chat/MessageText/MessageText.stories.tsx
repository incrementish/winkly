import type { Meta, StoryObj } from "@storybook/react-vite";
import { MessageBubble } from "../MessageBubble/MessageBubble";
import { MessageText } from "./MessageText";

const people = [
  { guestId: "alex", nickname: "Alex Morgan" },
  { guestId: "maya", nickname: "Maya Jensen" },
];

const meta = {
  title: "Chat/Message text",
  component: MessageText,
  args: {
    text: "Thanks @Alex Morgan and @Maya Jensen!",
    people,
    labelForPerson: (id) => {
      const person = people.find((entry) => entry.guestId === id);
      if (!person) throw new Error(`Unknown story person: ${id}`);
      return person.nickname;
    },
  },
  decorators: [
    (Story) => (
      <div className="bg-surface-base p-4">
        <MessageBubble>
          <Story />
        </MessageBubble>
      </div>
    ),
  ],
} satisfies Meta<typeof MessageText>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Mentions: Story = {};
export const PlainText: Story = {
  args: { text: "Hey everyone! How is your day going?" },
};

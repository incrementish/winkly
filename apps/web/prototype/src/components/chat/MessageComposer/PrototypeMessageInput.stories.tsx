import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { Partner } from "../../../../../src/chat/direct";
import { PrototypeMessageInput } from "./PrototypeMessageInput";

const people: Partner[] = [
  { guestId: "maya", nickname: "Maya Jensen", role: "guest", avatar: "other" },
  { guestId: "sam", nickname: "Sam Rivera", role: "guest", avatar: "other" },
];

function ComposerPreview({ initialValue }: { initialValue: string }) {
  const [value, setValue] = useState(initialValue);
  return (
    <form
      className="composer w-[360px]"
      onSubmit={(event) => event.preventDefault()}
    >
      <label id="message-label" className="sr-only" htmlFor="message">
        Message
      </label>
      <PrototypeMessageInput
        value={value}
        onChange={setValue}
        placeholder="Write a message..."
        people={people}
      />
    </form>
  );
}

const meta = {
  title: "Chat/Message composer",
  component: ComposerPreview,
  render: (args) => <ComposerPreview key={args.initialValue} {...args} />,
  args: { initialValue: "" },
} satisfies Meta<typeof ComposerPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Draft: Story = {
  args: { initialValue: "Hello! How is your day going?" },
};

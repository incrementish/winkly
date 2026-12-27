import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { MessageReactions } from "./MessageReactions";

function MessageReactionsPreview({ readOnly }: { readOnly: boolean }) {
  const [own, setOwn] = useState(["❤️", "👍"]);
  return (
    <div className="rounded-xl bg-surface-hover px-3 pt-6 pb-3">
      <MessageReactions
        received={[{ author: "Maya", emoji: "😆" }]}
        own={own}
        readOnly={readOnly}
        onRemove={(emoji) =>
          setOwn((current) => current.filter((value) => value !== emoji))
        }
      />
    </div>
  );
}

const meta = {
  title: "Chat/Message reactions",
  component: MessageReactionsPreview,
  args: { readOnly: false },
} satisfies Meta<typeof MessageReactionsPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Interactive: Story = {};
export const ReadOnly: Story = { args: { readOnly: true } };

import { useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { MessageQuote } from "../MessageQuote/MessageQuote";
import { MessageContent } from "../MessageText/MessageContent";
import { MessageComposer } from "./MessageComposer";
import type { PrototypeMessageInputHandle } from "./PrototypeMessageInput";

const portrait =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23b3a5cc'/%3E%3Ccircle cx='16' cy='13' r='6' fill='%23f8f3ff'/%3E%3Cpath d='M5 30c1-8 21-8 22 0' fill='%23f8f3ff'/%3E%3C/svg%3E";

function ComposerExample({
  introduction,
  initialReply,
}: {
  introduction: boolean;
  initialReply: boolean;
}) {
  const [value, setValue] = useState("");
  const [reply, setReply] = useState(initialReply);
  const [sent, setSent] = useState("");
  const inputRef = useRef<PrototypeMessageInputHandle>(null);
  return (
    <div className="w-125 max-w-full bg-surface-base">
      {sent && (
        <div role="status">
          <MessageContent text={sent} people={[]} labelForPerson={(id) => id} />
        </div>
      )}
      <MessageComposer
        conversationKey="maya"
        name="Maya"
        value={value}
        onChange={setValue}
        onSubmit={(event) => {
          event.preventDefault();
          setSent(value);
          setValue("");
          setReply(false);
        }}
        onEmoji={(emoji) => inputRef.current?.insertEmoji(emoji)}
        onGif={(url) => inputRef.current?.insertAttachment("gif", url)}
        onYouTube={(url) => inputRef.current?.insertAttachment("youtube", url)}
        needsIntroduction={introduction}
        people={[
          { guestId: "maya", nickname: "Maya", role: "guest", avatar: "other" },
        ]}
        inputRef={inputRef}
        reply={
          reply ? (
            <MessageQuote avatarSrc={portrait} author="Maya">
              Hello!
            </MessageQuote>
          ) : undefined
        }
        onCancelReply={() => {
          setReply(false);
          inputRef.current?.focus();
        }}
      />
    </div>
  );
}

const meta = {
  title: "Chat/Composer",
  component: ComposerExample,
  parameters: { layout: "fullscreen" },
  args: { introduction: false, initialReply: false },
  render: (args) => (
    <ComposerExample
      key={`${args.introduction}-${args.initialReply}`}
      {...args}
    />
  ),
} satisfies Meta<typeof ComposerExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Introduction: Story = { args: { introduction: true } };
export const Reply: Story = { args: { initialReply: true } };

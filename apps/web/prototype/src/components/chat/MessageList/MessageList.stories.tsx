import { useRef } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Avatar } from "../../people/Avatar/Avatar";
import { ConversationIntro } from "../ConversationIntro/ConversationIntro";
import { HistoryControls } from "../HistoryControls/HistoryControls";
import { MessageBubble } from "../MessageBubble/MessageBubble";
import { MessageRow } from "../MessageRow/MessageRow";
import { MessageList } from "./MessageList";

function MessageListExample({ empty }: { empty: boolean }) {
  const viewportRef = useRef<HTMLElement>(null);
  return (
    <div className="app show-chat h-[500px]">
      <div className="conversation-layout">
        <section
          className="conversation"
          aria-label="Conversation with Casual · Lounge"
        >
          <MessageList name="Casual · Lounge" viewportRef={viewportRef}>
            {empty ? (
              <p className="search-results">No messages found.</p>
            ) : (
              <>
                <ConversationIntro
                  name="Casual · Lounge"
                  description="A place for good conversations"
                  avatar={
                    <Avatar kind="room" color="lavender" theme="casual" />
                  }
                />
                <HistoryControls direction="beginning" />
                {Array.from({ length: 12 }, (_, index) => (
                  <MessageRow
                    key={index}
                    own={index % 2 === 1}
                    timestamp={index === 0 ? "Today at 10:24" : undefined}
                  >
                    <MessageBubble own={index % 2 === 1} tabIndex={0}>
                      {index % 2
                        ? "That sounds like a good plan!"
                        : "Hey everyone! How is your day going?"}
                    </MessageBubble>
                  </MessageRow>
                ))}
              </>
            )}
          </MessageList>
          {!empty && (
            <button
              type="button"
              onClick={() => {
                const viewport = viewportRef.current;
                if (viewport) viewport.scrollTop = viewport.scrollHeight;
              }}
            >
              Jump to latest
            </button>
          )}
        </section>
      </div>
    </div>
  );
}

const meta = {
  title: "Chat/Message list",
  component: MessageListExample,
  parameters: { layout: "fullscreen" },
  args: { empty: false },
} satisfies Meta<typeof MessageListExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Conversation: Story = {};
export const NoSearchResults: Story = { args: { empty: true } };

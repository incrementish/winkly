import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { MessageActions } from "../MessageActions/MessageActions";
import { MessageBubble } from "../MessageBubble/MessageBubble";
import { MessageReactions } from "../MessageReactions/MessageReactions";
import { MessageRow } from "./MessageRow";
import { PersonAvatarAction } from "../../ui/ActionMenu/ActionMenu";
import { MessageAvatar } from "../../people/Avatar/MessageAvatar";

const portrait =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23b3a5cc'/%3E%3Ccircle cx='16' cy='13' r='6' fill='%23f8f3ff'/%3E%3Cpath d='M5 30c1-8 21-8 22 0' fill='%23f8f3ff'/%3E%3C/svg%3E";

function MessageRowExample({
  own,
  grouped,
  initialReaction,
  notificationTarget,
}: {
  own: boolean;
  grouped: boolean;
  initialReaction: boolean;
  notificationTarget: boolean;
}) {
  const [reactions, setReactions] = useState(initialReaction ? ["👍"] : []);
  const [notice, setNotice] = useState("");

  function row(
    text: string,
    index: number,
    continuation: boolean,
    hasNext: boolean,
  ) {
    const timeId = `example-sent-${index}`;
    return (
      <MessageRow
        key={index}
        messageId={`example-${index}`}
        timestamp={index === 0 ? "Today at 10:24" : undefined}
        own={own}
        continuation={continuation}
        hasNext={hasNext}
        notificationTarget={notificationTarget && index === 0}
        avatar={
          <PersonAvatarAction>
            <button type="button" aria-label="Actions for Maya">
              <MessageAvatar>
                <img src={portrait} alt="" />
              </MessageAvatar>
            </button>
          </PersonAvatarAction>
        }
        sender={!own && !continuation ? "Maya Jensen" : undefined}
        reactions={
          index === 0 ? (
            <MessageReactions
              own={own ? [] : reactions}
              received={
                own && initialReaction ? [{ author: "Maya", emoji: "👍" }] : []
              }
              onRemove={(emoji) =>
                setReactions((current) =>
                  current.filter((value) => value !== emoji),
                )
              }
            />
          ) : undefined
        }
      >
        <MessageBubble own={own} tabIndex={0} describedBy={timeId}>
          {text}
        </MessageBubble>
        <MessageActions
          time="Today at 10:24"
          timeId={timeId}
          own={own}
          readOnly={false}
          reactions={reactions}
          onToggleReaction={(emoji) =>
            setReactions((current) =>
              current.includes(emoji)
                ? current.filter((value) => value !== emoji)
                : [...current, emoji],
            )
          }
          onReply={() => setNotice("Reply selected")}
          onReport={() => setNotice("Report selected")}
        />
      </MessageRow>
    );
  }

  return (
    <div className="w-150 max-w-full bg-surface-base p-6 text-white">
      {row("Hey everyone! How is your day going?", 0, false, grouped)}
      {grouped && row("I hope you are having a good day.", 1, true, false)}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}

const meta = {
  title: "Chat/Message row",
  component: MessageRowExample,
  parameters: { layout: "fullscreen" },
  args: {
    own: false,
    grouped: false,
    initialReaction: false,
    notificationTarget: false,
  },
  render: (args) => (
    <MessageRowExample
      key={`${args.own}-${args.grouped}-${args.initialReaction}`}
      {...args}
    />
  ),
} satisfies Meta<typeof MessageRowExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Received: Story = {};
export const Sent: Story = { args: { own: true } };
export const Grouped: Story = { args: { grouped: true } };
export const WithReaction: Story = { args: { initialReaction: true } };
export const NotificationTarget: Story = { args: { notificationTarget: true } };

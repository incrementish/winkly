import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Avatar } from "../../people/Avatar/Avatar";
import { NotificationGroup, type NotificationItem } from "./NotificationGroup";

const examples: NotificationItem[] = [
  {
    id: "mention",
    kind: "mention",
    label: "Maya mentioned you",
    when: "2 min ago",
    preview: "Are you coming along?",
  },
  {
    id: "reply",
    kind: "reply",
    label: "Maya replied to you",
    when: "1 hour ago",
    read: true,
    preview: "That sounds great!",
  },
];

function NotificationGroupPreview({
  initialItems,
}: {
  initialItems: NotificationItem[];
}) {
  const [items, setItems] = useState(initialItems);
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="w-[290px] rounded-xl bg-surface-notification p-1.5">
      {items.length > 0 ? (
        <ul className="m-0 list-none p-0">
          <NotificationGroup
            id="lounge"
            name="Casual · Lounge"
            dismissName="Casual · Lounge"
            avatar={
              <Avatar kind="room" color="lavender" theme="casual" small />
            }
            items={items}
            expanded={expanded}
            onToggle={() => setExpanded((value) => !value)}
            onOpen={(item) =>
              setItems((current) =>
                current.map((entry) =>
                  entry.id === item.id ? { ...entry, read: true } : entry,
                ),
              )
            }
            onDismiss={(id) =>
              setItems((current) => current.filter((entry) => entry.id !== id))
            }
          />
        </ul>
      ) : (
        <p>No notifications yet.</p>
      )}
    </div>
  );
}

const meta = {
  title: "Notifications/Notification group",
  component: NotificationGroupPreview,
  render: (args) => (
    <NotificationGroupPreview
      key={args.initialItems.map((item) => item.id).join("-")}
      {...args}
    />
  ),
  args: { initialItems: examples },
} satisfies Meta<typeof NotificationGroupPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Multiple: Story = {};
export const Single: Story = { args: { initialItems: [examples[0]] } };
export const Read: Story = { args: { initialItems: [{ ...examples[1] }] } };

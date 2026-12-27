import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Avatar } from "../../people/Avatar/Avatar";
import {
  NotificationGroup,
  type NotificationItem,
} from "../NotificationGroup/NotificationGroup";
import { NotificationPopover } from "./NotificationPopover";

function NotificationExample({ initialCount }: { initialCount: number }) {
  const [items, setItems] = useState<NotificationItem[]>(
    initialCount > 0
      ? [
          {
            id: "mention",
            kind: "mention",
            label: "Maya mentioned you",
            when: "2 min ago",
            preview: "Are you coming along?",
          },
        ]
      : [],
  );
  return (
    <div className="flex justify-end p-6">
      <NotificationPopover
        count={items.length ? initialCount : 0}
        hasNotifications={items.length > 0}
      >
        {(close) => (
          <NotificationGroup
            id="lounge"
            name="Casual · Lounge"
            dismissName="Casual · Lounge"
            avatar={
              <Avatar kind="room" color="lavender" theme="casual" small />
            }
            items={items}
            expanded={false}
            onToggle={() => {}}
            onOpen={close}
            onDismiss={(id) =>
              setItems((current) => current.filter((item) => item.id !== id))
            }
          />
        )}
      </NotificationPopover>
    </div>
  );
}

const meta = {
  title: "Notifications/Notification popover",
  component: NotificationExample,
  args: { initialCount: 1 },
  render: (args) => <NotificationExample key={args.initialCount} {...args} />,
} satisfies Meta<typeof NotificationExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Unread: Story = {};
export const Empty: Story = { args: { initialCount: 0 } };
export const Many: Story = { args: { initialCount: 15 } };

import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { MoreHorizontal } from "lucide-react";
import { PersonActionMenu, RoomActionMenu } from "./ChatActionMenu";

function ChatActionMenuExample({
  room,
  initiallyBlocked,
  initiallyReported,
}: {
  room: boolean;
  initiallyBlocked: boolean;
  initiallyReported: boolean;
}) {
  const [favorite, setFavorite] = useState(false);
  const [muted, setMuted] = useState(false);
  const [blocked, setBlocked] = useState(initiallyBlocked);
  const [reported, setReported] = useState(initiallyReported);
  const shared = {
    name: room ? "Casual · Lounge" : "Maya Jensen",
    content: <MoreHorizontal size={20} aria-hidden="true" />,
    buttonClassName:
      "grid size-10 place-items-center rounded-full border-0 bg-surface-hover text-white",
    favorite,
    notificationsOff: muted,
    onFavorite: () => setFavorite((current) => !current),
    onToggleNotifications: () => setMuted((current) => !current),
    onRemove: favorite || blocked || reported ? undefined : () => {},
  };
  return room ? (
    <RoomActionMenu {...shared} />
  ) : (
    <PersonActionMenu
      {...shared}
      blocked={blocked}
      reported={reported}
      onProfile={() => {}}
      onBlock={() => setBlocked((current) => !current)}
      onReport={() => {
        setBlocked(true);
        setReported(true);
      }}
      onViewReport={() => {}}
    />
  );
}

const meta = {
  title: "Chat/Action menus",
  component: ChatActionMenuExample,
  args: { room: false, initiallyBlocked: false, initiallyReported: false },
  render: (args) => (
    <ChatActionMenuExample
      key={`${args.room}-${args.initiallyBlocked}-${args.initiallyReported}`}
      {...args}
    />
  ),
} satisfies Meta<typeof ChatActionMenuExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Person: Story = {};
export const Blocked: Story = { args: { initiallyBlocked: true } };
export const Reported: Story = {
  args: { initiallyBlocked: true, initiallyReported: true },
};
export const Room: Story = { args: { room: true } };

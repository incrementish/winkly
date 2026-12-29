import type { Meta, StoryObj } from "@storybook/react-vite";
import { MoreHorizontal } from "lucide-react";
import { Avatar } from "../../people/Avatar/Avatar";
import {
  FavoriteTag,
  MutedTag,
  SafetyTags,
} from "../../people/PersonTags/PersonTags";
import { SidebarListItem } from "./SidebarListItem";
import { SidebarAction } from "./SidebarAction";
import { UnreadCountBadge } from "../../ui/UnreadCountBadge/UnreadCountBadge";

const portrait =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23b3a5cc'/%3E%3Ccircle cx='16' cy='13' r='6' fill='%23f8f3ff'/%3E%3Cpath d='M8 27c1-8 15-8 16 0' fill='%23f8f3ff'/%3E%3C/svg%3E";

const meta = {
  title: "Layout/Sidebar list item",
  component: SidebarListItem,
  args: {
    id: "maya",
    name: "Maya Jensen",
    avatar: (
      <Avatar kind="person" color="peach" src={portrait} presence="online" />
    ),
    status: "Active now",
    time: "12 min ago",
    summary: "Looking forward to it!",
    onOpen: () => {},
    actions: (
      <SidebarAction>
        <button type="button" aria-label="Actions for Maya Jensen">
          <MoreHorizontal size={20} aria-hidden="true" />
        </button>
      </SidebarAction>
    ),
  },
  decorators: [
    (Story) => (
      <div className="w-80 bg-surface-base p-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SidebarListItem>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Person: Story = {};
export const Selected: Story = { args: { selected: true } };
export const UnreadFavorite: Story = {
  args: {
    highlighted: true,
    unreadLabel: "Unread",
    leadingBadges: <FavoriteTag />,
    badges: <UnreadCountBadge>5+</UnreadCountBadge>,
  },
};
export const MutedUnread: Story = {
  args: { unreadLabel: "Unread", leadingBadges: <MutedTag /> },
};
export const FavoriteAndMuted: Story = {
  args: {
    leadingBadges: (
      <>
        <FavoriteTag />
        <MutedTag />
      </>
    ),
  },
};
export const Blocked: Story = {
  args: { badges: <SafetyTags blocked reported={false} /> },
};
export const LongSummary: Story = {
  args: {
    summary:
      "This longer message preview stays on one line and is truncated when it runs out of space.",
  },
};
export const RoomNotification: Story = {
  args: {
    name: "Casual · Lounge",
    avatar: <Avatar kind="room" color="lavender" theme="casual" />,
    status: undefined,
    time: undefined,
    summary: "42 here · You wrote 2 min ago",
    highlighted: true,
    unreadLabel: "Unread notification",
    badges: <UnreadCountBadge>5+</UnreadCountBadge>,
    actions: undefined,
  },
};
export const RoomMember: Story = {
  args: {
    kind: "member",
    nameBadges: <FavoriteTag />,
    time: undefined,
    summary: "Woman · 28",
  },
};
export const Moderator: Story = {
  args: {
    kind: "member",
    name: "Morgan Lee",
    moderator: true,
    avatar: (
      <Avatar
        kind="person"
        color="moderator-avatar"
        src={portrait}
        presence="online"
      />
    ),
    time: undefined,
    summary: "Moderator · 41",
    actions: undefined,
  },
};

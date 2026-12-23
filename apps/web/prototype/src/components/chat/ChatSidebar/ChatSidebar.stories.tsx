import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  SidebarList,
  SidebarListEmpty,
} from "../../layout/SidebarList/SidebarList";
import { SidebarListItem } from "../../layout/SidebarListItem/SidebarListItem";
import { Avatar } from "../../people/Avatar/Avatar";
import { FavoriteTag } from "../../people/PersonTags/PersonTags";
import type { ChatFilter } from "../ChatFilters/ChatFilters";
import { ChatSidebar } from "./ChatSidebar";
import { AppLayout } from "../../layout/AppShell/AppShell";

const portrait =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23b3a5cc'/%3E%3Ccircle cx='16' cy='13' r='6' fill='%23f8f3ff'/%3E%3Cpath d='M5 30c1-8 21-8 22 0' fill='%23f8f3ff'/%3E%3C/svg%3E";
const chats = [
  {
    id: "maya",
    name: "Maya Jensen",
    summary: "Looking forward to it!",
    room: false,
    favorite: true,
    unread: false,
  },
  {
    id: "jules",
    name: "Jules",
    summary: "I'd love to hear more about your ideas!",
    room: false,
    favorite: false,
    unread: true,
  },
  {
    id: "lounge",
    name: "Casual · Lounge",
    summary: "42 here · You wrote 4 min ago",
    room: true,
    favorite: false,
    unread: false,
  },
];

function ChatSidebarExample({
  initiallyHidden,
  initiallyRooms,
}: {
  initiallyHidden: boolean;
  initiallyRooms: boolean;
}) {
  const [hidden, setHidden] = useState(initiallyHidden);
  const [roomsSelected, setRoomsSelected] = useState(initiallyRooms);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ChatFilter>("All");
  const [selected, setSelected] = useState("maya");
  const [focused, setFocused] = useState<string | null>(null);
  const visible = chats.filter((chat) => {
    if (!chat.name.toLowerCase().includes(query.trim().toLowerCase()))
      return false;
    if (filter === "Unread") return chat.unread;
    if (filter === "Rooms") return chat.room;
    if (filter === "People") return !chat.room;
    if (filter === "Favorites") return chat.favorite;
    return filter !== "Blocked & reported";
  });
  const stopId = visible.some((chat) => chat.id === focused)
    ? focused
    : (visible.find((chat) => chat.id === selected)?.id ?? visible[0]?.id);
  return (
    <div>
      <button
        type="button"
        aria-controls="chat-sidebar"
        aria-expanded={!hidden}
        onClick={() => setHidden(!hidden)}
      >
        Toggle chats
      </button>
      <AppLayout>
        <div className={`h-137.5 ${hidden ? "sidebar-collapsed" : ""}`}>
          <ChatSidebar
            hidden={hidden}
            roomsSelected={roomsSelected}
            onBrowseRooms={() => setRoomsSelected(true)}
            query={query}
            onQueryChange={setQuery}
            filter={filter}
            onFilterChange={setFilter}
          >
            <SidebarList
              kind="chat"
              label="Chat list"
              onFocusedChange={setFocused}
            >
              {visible.map((chat) => (
                <SidebarListItem
                  key={chat.id}
                  id={chat.id}
                  name={chat.name}
                  avatar={
                    chat.room ? (
                      <Avatar kind="room" color="lavender" theme="casual" />
                    ) : (
                      <Avatar
                        kind="person"
                        color="peach"
                        src={portrait}
                        presence="online"
                      />
                    )
                  }
                  status={chat.room ? undefined : "Active now"}
                  summary={chat.summary}
                  highlighted={chat.unread}
                  unreadLabel={chat.unread ? "Unread" : undefined}
                  selected={!roomsSelected && selected === chat.id}
                  tabIndex={chat.id === stopId ? 0 : -1}
                  leadingBadges={chat.favorite ? <FavoriteTag /> : undefined}
                  onOpen={() => {
                    setSelected(chat.id);
                    setRoomsSelected(false);
                  }}
                />
              ))}
              {visible.length === 0 && (
                <SidebarListEmpty>No chats found.</SidebarListEmpty>
              )}
            </SidebarList>
          </ChatSidebar>
        </div>
      </AppLayout>
    </div>
  );
}

const meta = {
  title: "Chat/Chat sidebar",
  component: ChatSidebarExample,
  parameters: { layout: "fullscreen" },
  args: { initiallyHidden: false, initiallyRooms: false },
  render: (args) => (
    <ChatSidebarExample
      key={`${args.initiallyHidden}-${args.initiallyRooms}`}
      {...args}
    />
  ),
} satisfies Meta<typeof ChatSidebarExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Chats: Story = {};
export const RoomsSelected: Story = { args: { initiallyRooms: true } };
export const Collapsed: Story = { args: { initiallyHidden: true } };

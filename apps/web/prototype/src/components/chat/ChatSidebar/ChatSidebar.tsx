import type { ReactNode } from "react";
import { Compass } from "lucide-react";
import { SidebarContent } from "../../layout/SidebarContent/SidebarContent";
import { SidebarHeading } from "../../layout/SidebarHeading/SidebarHeading";
import { Sidebar } from "../../layout/Sidebar/Sidebar";
import { SearchField } from "../../ui/SearchField/SearchField";
import { ChatFilters, type ChatFilter } from "../ChatFilters/ChatFilters";

export function ChatSidebar({
  hidden,
  roomsSelected,
  onBrowseRooms,
  query,
  onQueryChange,
  filter,
  onFilterChange,
  children,
}: {
  hidden: boolean;
  roomsSelected: boolean;
  onBrowseRooms: () => void;
  query: string;
  onQueryChange: (value: string) => void;
  filter: ChatFilter;
  onFilterChange: (value: ChatFilter) => void;
  children: ReactNode;
}) {
  return (
    <Sidebar>
      <aside
        id="chat-sidebar"
        className={`transition-sidebar-margin duration-240 ease-sidebar motion-reduce:transition-none chat-mobile:ml-0 chat-mobile:[.show-chat_&]:hidden chat-mobile:[.sidebar-collapsed:not(.show-chat)_&]:flex ${hidden ? "-ml-sidebar" : ""}`}
        aria-label="Chats"
        aria-hidden={hidden}
        inert={hidden}
      >
        <SidebarHeading>
          <h1>Chats</h1>
          <button
            type="button"
            className={`browse-rooms-button inline-flex items-center gap-inline-compact rounded-lg border-0 px-inline-loose py-2 text-label! font-semibold! ${roomsSelected ? "bg-surface-tab-selected text-text-tab-selected" : "bg-surface-tab text-text-tab hover:bg-surface-hover"}`}
            aria-current={roomsSelected ? "page" : undefined}
            onClick={onBrowseRooms}
          >
            <Compass size={16} aria-hidden="true" />
            Rooms
          </button>
        </SidebarHeading>
        <SidebarContent
          controls={
            <>
              <SearchField
                label="Search chats"
                value={query}
                onChange={onQueryChange}
              />
              <ChatFilters value={filter} onChange={onFilterChange} />
            </>
          }
        >
          {children}
        </SidebarContent>
      </aside>
    </Sidebar>
  );
}

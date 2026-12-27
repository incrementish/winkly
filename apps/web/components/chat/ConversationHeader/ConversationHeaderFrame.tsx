import type { ReactNode } from "react";

export function ConversationHeaderFrame({
  children,
  roomTheme,
  searching = false,
  hasMembersToggle = false,
}: {
  children: ReactNode;
  roomTheme?: string;
  searching?: boolean;
  hasMembersToggle?: boolean;
}) {
  return (
    <header
      className={`conversation-header flex min-h-conversation-header items-center gap-inline-loose border-0 border-b border-solid px-inset-wide py-3 shadow-conversation-header chat-mobile:min-h-16 chat-mobile:px-3.5 chat-mobile:py-2.5 ${roomTheme !== undefined ? `border-room-border bg-room-header ${hasMembersToggle ? "" : "pr-room-header-end chat-mobile:pr-room-header-end-mobile"}` : "border-border-divider"} ${searching ? "searching chat-mobile:[&_.avatar]:hidden chat-mobile:[&_.person-avatar-button]:hidden chat-mobile:[&_.header-name]:hidden chat-mobile:[&_.message-search]:w-auto chat-mobile:[&_.message-search]:flex-1" : ""}`}
      data-room-theme={roomTheme}
    >
      {children}
    </header>
  );
}

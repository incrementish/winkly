import type { ReactNode } from "react";

export function SidebarHeading({
  children,
  roomTheme,
  room = false,
}: {
  children: ReactNode;
  roomTheme?: string;
  room?: boolean;
}) {
  return (
    <div
      className={`sidebar-heading flex min-h-conversation-header shrink-0 items-center justify-between border-0 border-b border-solid border-border-sidebar-heading bg-surface-base px-5 ${room ? "chat-mobile:min-h-site-header chat-mobile:pr-site-header" : ""}`}
      data-room-theme={roomTheme}
    >
      {children}
    </div>
  );
}

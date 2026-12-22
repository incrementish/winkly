import type { MouseEventHandler, ReactNode } from "react";

type SidebarListItemProps = {
  id: string;
  name: string;
  avatar: ReactNode;
  summary: ReactNode;
  kind?: "chat" | "member";
  moderator?: boolean;
  status?: string;
  time?: string;
  nameBadges?: ReactNode;
  badges?: ReactNode;
  actions?: ReactNode;
  selected?: boolean;
  highlighted?: boolean;
  unreadLabel?: "Unread" | "Unread notification";
  tabIndex?: number;
  onOpen: MouseEventHandler<HTMLButtonElement>;
};

export function SidebarListItem({
  id,
  name,
  avatar,
  summary,
  kind = "chat",
  moderator = false,
  status,
  time,
  nameBadges,
  badges,
  actions,
  selected = false,
  highlighted = false,
  unreadLabel,
  tabIndex,
  onOpen,
}: SidebarListItemProps) {
  return (
    <div
      className="chat-list-item relative"
      data-chat-id={kind === "chat" ? id : undefined}
      data-member-id={kind === "member" ? id : undefined}
    >
      <button
        type="button"
        className={`chat-row flex w-full items-center gap-3 rounded-[9px] border-0 bg-transparent p-2.5 text-left text-inherit hover:bg-surface-sidebar-hover focus-visible:outline-offset-[-2px] ${kind === "member" ? "member-row" : ""} ${moderator ? "moderator-row" : ""} ${selected ? "selected" : ""} ${highlighted ? "unread" : ""}`}
        tabIndex={tabIndex}
        onClick={onOpen}
      >
        {selected && (
          <span className="sr-only desktop-current">Current chat</span>
        )}
        {status && <span className="sr-only">{status}</span>}
        {unreadLabel && <span className="sr-only">{unreadLabel}</span>}
        {avatar}
        <span className="row-copy min-w-0 flex-1">
          <span className="row-top flex items-center justify-between gap-[7px]">
            <span className="row-name flex min-w-0 flex-1 items-center gap-[5px] text-inherit">
              <strong className="truncate text-[14px]">{name}</strong>
              {nameBadges}
            </span>
            {time !== undefined && (
              <span className="row-time shrink-0 text-[11px] text-text-caption">
                {time}
              </span>
            )}
          </span>
          <span className="row-bottom mt-[5px] flex items-center justify-between gap-[7px] text-[12px] text-text-muted">
            <span className="truncate">{summary}</span>
            <span className="row-badges inline-flex shrink-0 items-center gap-[5px] empty:hidden">
              {badges}
            </span>
          </span>
        </span>
      </button>
      {actions}
    </div>
  );
}

import {
  cloneElement,
  useId,
  type MouseEventHandler,
  type ReactElement,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";

export function SidebarRowSurface({
  children,
  kind = "chat",
  moderator = false,
  selected = false,
  highlighted = false,
}: {
  children: ReactElement<{ className?: string }>;
  kind?: "chat" | "member";
  moderator?: boolean;
  selected?: boolean;
  highlighted?: boolean;
}) {
  return cloneElement(children, {
    className: `chat-row flex w-full items-center gap-3 rounded-list-item border-0 p-2.5 text-left text-inherit focus-visible:-outline-offset-2! ${highlighted ? "bg-surface-sidebar-unread hover:bg-surface-sidebar-unread-hover" : selected ? "bg-surface-sidebar-selected" : moderator ? "bg-surface-sidebar-moderator" : "bg-transparent"} ${!highlighted && moderator ? "hover:bg-surface-sidebar-moderator-hover" : !highlighted && !selected ? "hover:bg-surface-sidebar-hover" : ""} ${selected ? `${highlighted ? "" : "chat-mobile:bg-transparent"} chat-mobile:hover:bg-surface-sidebar-hover` : ""} ${kind === "member" ? "member-row" : ""} ${moderator ? "moderator-row [&_strong]:text-text-sidebar-moderator [&_.member-category-label]:text-text-sidebar-moderator [&_.member-category-label_svg]:text-text-sidebar-moderator" : ""} ${selected ? "selected" : ""} ${highlighted ? "unread" : ""} ${children.props.className ?? ""}`,
  });
}

type SidebarListItemProps = {
  id: string;
  navigationId?: string;
  name: ReactNode;
  avatar: ReactNode;
  summary: ReactNode;
  kind?: "chat" | "member";
  moderator?: boolean;
  status?: string;
  time?: ReactNode;
  nameBadges?: ReactNode;
  leadingBadges?: ReactNode;
  badges?: ReactNode;
  actions?: ReactNode;
  selected?: boolean;
  highlighted?: boolean;
  unreadLabel?: "Unread" | "Unread notification";
  tabIndex?: number;
  ariaLabel?: string;
  description?: string;
  disabled?: boolean;
  buttonTestId?: string;
  onOpen: MouseEventHandler<HTMLButtonElement>;
};

export function SidebarListItem({
  id,
  navigationId,
  name,
  avatar,
  summary,
  kind = "chat",
  moderator = false,
  status,
  time,
  nameBadges,
  leadingBadges,
  badges,
  actions,
  selected = false,
  highlighted = false,
  unreadLabel,
  tabIndex,
  ariaLabel,
  description,
  disabled,
  buttonTestId,
  onOpen,
}: SidebarListItemProps) {
  const { t } = useTranslation("prototype");
  const descriptionId = useId();
  return (
    <div
      className="chat-list-item group/sidebar-row relative [&+.chat-list-item]:mt-0.5 [&:has(.chat-list-actions)_:is(.row-name,.row-bottom>span:first-child)]:max-w-sidebar-action-copy [&:has(.chat-list-actions):is(:hover,:has(:focus-visible),:has(.chat-list-actions[data-open]))_:is(.row-time,.row-badges)]:opacity-0 touch-or-chat:[&:has(.chat-list-actions)_.row-time]:opacity-0 touch-or-chat:[&:has(.chat-list-actions)_.row-badges]:mr-avatar touch-or-chat:[&:has(.chat-list-actions)_.row-badges]:opacity-100"
      data-chat-id={kind === "chat" ? id : undefined}
      data-member-id={kind === "member" ? id : undefined}
      data-sidebar-nav-id={navigationId}
    >
      <SidebarRowSurface
        kind={kind}
        moderator={moderator}
        selected={selected}
        highlighted={highlighted}
      >
        <button
          type="button"
          tabIndex={tabIndex}
          aria-label={ariaLabel}
          aria-describedby={description ? descriptionId : undefined}
          disabled={disabled}
          data-testid={buttonTestId}
          onClick={onOpen}
          className={disabled ? "disabled:opacity-40" : undefined}
        >
          {description && (
            <span id={descriptionId} className="sr-only">
              {description}
            </span>
          )}
          {selected && (
            <span className="sr-only desktop-current chat-mobile:hidden">
              {t("currentChat")}
            </span>
          )}
          {status && <span className="sr-only">{status}</span>}
          {unreadLabel && (
            <span className="sr-only">
              {t(
                unreadLabel === "Unread"
                  ? "unreadSingle"
                  : "unreadNotifications",
                { count: 1 },
              )}
            </span>
          )}
          {avatar}
          <span className="row-copy min-w-0 flex-1">
            <span className="row-top flex items-center justify-between gap-inline-compact">
              <span className="row-name flex min-w-0 flex-1 items-center gap-inline-tight text-inherit">
                <strong className="truncate text-body">{name}</strong>
                {nameBadges}
              </span>
              {time !== undefined && (
                <span className="row-time shrink-0 text-micro text-text-caption">
                  {time}
                </span>
              )}
            </span>
            <span className="row-bottom mt-inline-tight flex items-center justify-between gap-inline-compact text-caption text-text-muted">
              <span className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="inline-flex shrink-0 items-center gap-1.5 after:block after:h-3 after:w-px after:bg-status-separator empty:hidden">
                  {leadingBadges}
                </span>
                <span className="truncate">{summary}</span>
              </span>
              <span className="row-badges inline-flex shrink-0 items-center gap-inline-tight empty:hidden">
                {badges}
              </span>
            </span>
          </span>
        </button>
      </SidebarRowSurface>
      {actions}
    </div>
  );
}

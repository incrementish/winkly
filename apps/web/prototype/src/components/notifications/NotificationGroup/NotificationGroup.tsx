import type { ReactNode } from "react";
import {
  AtSign,
  ChevronDown,
  Heart,
  MessagesSquare,
  Reply,
  UserRoundPlus,
  X,
  type LucideIcon,
} from "lucide-react";

export type NotificationItem = {
  id: string;
  kind: "message" | "mention" | "reply" | "reaction" | "request";
  label: string;
  when: string;
  messageId?: string;
  read?: boolean;
  preview?: ReactNode;
};

const icons: Record<NotificationItem["kind"], LucideIcon> = {
  message: MessagesSquare,
  mention: AtSign,
  reply: Reply,
  reaction: Heart,
  request: UserRoundPlus,
};

export function NotificationGroup({
  id,
  name,
  dismissName,
  avatar,
  items,
  expanded,
  onToggle,
  onOpen,
  onDismiss,
}: {
  id: string;
  name: string;
  dismissName: string;
  avatar: ReactNode;
  items: NotificationItem[];
  expanded: boolean;
  onToggle: () => void;
  onOpen: (item: NotificationItem) => void;
  onDismiss: (id: string) => void;
}) {
  const first = items[0];
  if (!first) throw new Error("A notification group must not be empty.");
  const expandable = items.length > 1;
  const unreadCount = items.filter((item) => !item.read).length;
  return (
    <li>
      <div
        className="notification-row flex min-w-0 items-center rounded-lg pr-2.5"
        data-read={unreadCount === 0 || undefined}
      >
        <button
          type="button"
          className="notification-chat flex w-full min-w-0 flex-1 items-center gap-2.5 rounded-lg border-0 bg-transparent px-2.5 py-[9px] text-left text-inherit"
          aria-expanded={expandable ? expanded : undefined}
          aria-controls={expandable ? `notification-group-${id}` : undefined}
          onClick={() => (expandable ? onToggle() : onOpen(first))}
        >
          {avatar}
          <span className="min-w-0 flex-1">
            <span className="notification-chat-name block truncate text-[14px] font-semibold">
              {name}
            </span>
            <span
              className="mt-[3px] block truncate text-[12px] text-text-subtle"
              title={first.label}
            >
              {first.label}
            </span>
          </span>
          {unreadCount > 1 ? (
            <span
              className="notification-count"
              aria-label={`${unreadCount} unread notifications`}
            >
              {unreadCount}
            </span>
          ) : (
            <span className="shrink-0 text-[11px] text-text-subtle">
              {unreadCount ? "Unread" : "Read"}
            </span>
          )}
          {expandable && (
            <ChevronDown
              size={16}
              className="notification-expand w-8 shrink-0"
              aria-hidden="true"
            />
          )}
        </button>
        {!expandable && (
          <button
            type="button"
            className="notification-dismiss pointer-events-none grid size-8 shrink-0 place-items-center rounded-full border-0 bg-transparent p-0 text-text-subtle opacity-0"
            aria-label={`Dismiss ${first.label} from ${dismissName}`}
            onClick={() => onDismiss(first.id)}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {expandable && (
        <ul
          id={`notification-group-${id}`}
          className="notification-details mt-0 mr-0 mb-1.5 ml-5 list-none border-0 border-l border-solid border-border-notification-thread py-0 pr-0 pl-2"
          hidden={!expanded}
        >
          {items.map((item) => {
            const Icon = icons[item.kind];
            return (
              <li
                key={item.id}
                className="notification-row flex min-w-0 items-center rounded-lg pr-2.5"
                data-read={item.read || undefined}
              >
                <button
                  type="button"
                  className="notification-item flex w-full min-w-0 flex-1 items-start gap-2 rounded-lg border-0 bg-transparent px-2.5 py-[9px] text-left text-inherit"
                  onClick={() => onOpen(item)}
                >
                  <Icon
                    size={18}
                    className="mt-px shrink-0 text-text-notification-icon"
                    aria-hidden="true"
                    fill={item.kind === "reaction" ? "currentColor" : "none"}
                  />
                  <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-1 text-[12px] leading-[18px] [overflow-wrap:anywhere]">
                    <strong>{item.label}</strong>
                    {item.preview && (
                      <span className="truncate text-text-subtle">
                        {item.preview}
                      </span>
                    )}
                    <span className="text-[11px] text-text-notification-meta">
                      {item.read ? "Read" : "Unread"} · {item.when}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  className="notification-dismiss pointer-events-none grid size-8 shrink-0 place-items-center rounded-full border-0 bg-transparent p-0 text-text-subtle opacity-0"
                  aria-label={`Dismiss ${item.label} from ${dismissName}, ${item.when}`}
                  onClick={() => onDismiss(item.id)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

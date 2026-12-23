import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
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
import { NotificationCount } from "../NotificationCount/NotificationCount";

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

function NotificationDismiss({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="notification-dismiss pointer-events-none grid size-8 shrink-0 place-items-center rounded-full border-0 bg-transparent p-0 text-text-subtle opacity-0 hover:bg-surface-dismiss-hover focus-visible:bg-surface-dismiss-hover group-hover/notification:pointer-events-auto group-hover/notification:opacity-100 group-has-[:focus-visible]/notification:pointer-events-auto group-has-[:focus-visible]/notification:opacity-100 touch-or-chat:pointer-events-auto touch-or-chat:opacity-100"
      aria-label={label}
      onClick={onClick}
    >
      <X size={16} aria-hidden="true" />
    </button>
  );
}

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
  const { t } = useTranslation("prototype");
  const first = items[0];
  if (!first) throw new Error("A notification group must not be empty.");
  const expandable = items.length > 1;
  const unreadCount = items.filter((item) => !item.read).length;
  return (
    <li>
      <div
        className="notification-row group/notification flex min-w-0 items-center rounded-lg pr-2.5 hover:bg-surface-option-selected has-[>:focus-visible]:bg-surface-option-selected"
        data-read={unreadCount === 0 || undefined}
      >
        <button
          type="button"
          className="notification-chat flex w-full min-w-0 flex-1 items-center gap-2.5 rounded-lg border-0 bg-transparent px-2.5 py-control-inset text-left text-inherit aria-[expanded]:pr-0"
          aria-expanded={expandable ? expanded : undefined}
          aria-controls={expandable ? `notification-group-${id}` : undefined}
          onClick={() => (expandable ? onToggle() : onOpen(first))}
        >
          {avatar}
          <span className="min-w-0 flex-1">
            <span
              className={`block truncate text-body ${unreadCount === 0 ? "font-normal text-text-secondary" : "font-semibold"}`}
            >
              {name}
            </span>
            <span
              className="mt-inset-minimal block truncate text-caption text-text-subtle"
              title={first.label}
            >
              {first.label}
            </span>
          </span>
          {unreadCount > 1 ? (
            <NotificationCount
              aria-label={t("unreadNotificationCount", { count: unreadCount })}
            >
              {unreadCount}
            </NotificationCount>
          ) : (
            <span className="shrink-0 text-micro text-text-subtle">
              {t(unreadCount ? "unreadSingle" : "read")}
            </span>
          )}
          {expandable && (
            <ChevronDown
              size={16}
              className={`w-8 shrink-0 ${expanded ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          )}
        </button>
        {!expandable && (
          <NotificationDismiss
            label={t("dismissNotification", {
              label: first.label,
              name: dismissName,
            })}
            onClick={() => onDismiss(first.id)}
          />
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
                className="notification-row group/notification flex min-w-0 items-center rounded-lg pr-2.5 hover:bg-surface-option-selected has-[>:focus-visible]:bg-surface-option-selected"
                data-read={item.read || undefined}
              >
                <button
                  type="button"
                  className="notification-item flex w-full min-w-0 flex-1 items-start gap-2 rounded-lg border-0 bg-transparent px-2.5 py-control-inset text-left text-inherit"
                  onClick={() => onOpen(item)}
                >
                  <Icon
                    size={18}
                    className="mt-px shrink-0 text-text-notification-icon"
                    aria-hidden="true"
                    fill={item.kind === "reaction" ? "currentColor" : "none"}
                  />
                  <span className="grid min-w-0 flex-1 grid-cols-1 gap-1 text-caption leading-context wrap-anywhere">
                    <strong
                      className={
                        item.read ? "font-normal text-text-secondary" : ""
                      }
                    >
                      {item.label}
                    </strong>
                    {item.preview && (
                      <span className="truncate text-text-subtle">
                        {item.preview}
                      </span>
                    )}
                    <span className="text-micro text-text-notification-meta">
                      {t(item.read ? "read" : "unreadSingle")} · {item.when}
                    </span>
                  </span>
                </button>
                <NotificationDismiss
                  label={t("dismissNotificationWithTime", {
                    label: item.label,
                    name: dismissName,
                    time: item.when,
                  })}
                  onClick={() => onDismiss(item.id)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

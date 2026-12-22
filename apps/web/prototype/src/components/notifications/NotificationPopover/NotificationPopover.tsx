import { useId, type ReactNode, type Ref } from "react";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { Bell } from "lucide-react";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";

export function NotificationPopover({
  count,
  hasNotifications,
  buttonRef,
  children,
}: {
  count: number;
  hasNotifications: boolean;
  buttonRef?: Ref<HTMLButtonElement>;
  children: (close: () => void) => ReactNode;
}) {
  const countId = useId();
  return (
    <Popover className="header-popover">
      <PopoverButton
        ref={buttonRef}
        className="header-control notification-button"
        aria-label="Notifications"
        aria-describedby={count > 0 ? countId : undefined}
      >
        <Bell size={21} fill={count > 0 ? "currentColor" : "none"} />
        {count > 0 && (
          <span id={countId} className="notification-count notification-badge">
            {count > 10 ? "10+" : count}
            <span className="sr-only">
              {" "}
              unread {count === 1 ? "notification" : "notifications"}
            </span>
          </span>
        )}
      </PopoverButton>
      <PopoverPanel
        as={ScrollArea}
        anchor="bottom end"
        className="dropdown-panel header-panel"
      >
        {({ close }) => (
          <>
            <h2>Notifications</h2>
            {hasNotifications ? (
              <ul className="notification-list m-0 grid list-none grid-cols-[minmax(0,1fr)] p-0">
                {children(close)}
              </ul>
            ) : (
              <p>No notifications yet.</p>
            )}
          </>
        )}
      </PopoverPanel>
    </Popover>
  );
}

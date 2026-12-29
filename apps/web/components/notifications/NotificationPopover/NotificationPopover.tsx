import { useId, type ReactNode, type Ref } from "react";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { Bell } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";
import { HeaderControl } from "../../layout/HeaderControl/HeaderControl";
import { NotificationCount } from "../NotificationCount/NotificationCount";
import { FloatingPanel } from "../../ui/FloatingPanel/FloatingPanel";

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
  const { t } = useTranslation("prototype");
  const countId = useId();
  return (
    <Popover>
      <HeaderControl>
        <PopoverButton
          ref={buttonRef}
          className="relative"
          aria-label={t("notifications")}
          aria-describedby={count > 0 ? countId : undefined}
        >
          <Bell size={21} fill={count > 0 ? "currentColor" : "none"} />
          {count > 0 && (
            <NotificationCount
              id={countId}
              badge
              className="absolute -top-inset-minimal -right-inline-tight"
            >
              {count > 10 ? "10+" : count}
              <span className="sr-only">
                {" "}
                {t("unreadNotifications", { count })}
              </span>
            </NotificationCount>
          )}
        </PopoverButton>
      </HeaderControl>
      <FloatingPanel>
        <PopoverPanel
          as={ScrollArea}
          anchor="bottom end"
          className="scroll-inset w-notification-panel overflow-auto rounded-xl border border-solid border-border-default bg-surface-notification p-1.5 shadow-attachment"
        >
          {({ close }) => (
            <>
              <h2 className="px-2.5 py-control-inset text-copy">
                {t("notifications")}
              </h2>
              {hasNotifications ? (
                <ul className="notification-list m-0 grid list-none grid-cols-1 p-0">
                  {children(close)}
                </ul>
              ) : (
                <p className="px-2.5 py-control-inset text-label text-text-subtle">
                  {t("noNotifications")}
                </p>
              )}
            </>
          )}
        </PopoverPanel>
      </FloatingPanel>
    </Popover>
  );
}

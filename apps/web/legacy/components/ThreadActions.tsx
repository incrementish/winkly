import { Ban, Bell, BellOff, Flag, UserCheck, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { DirectThread } from "../chat/direct";
import { ActionMenu, ActionMenuItem } from "./ActionMenu";

export function ThreadActions({
  thread,
  name,
  menuWidth,
  blocked,
  onSetMuted,
  onSetBlocked,
  onRemove,
  onViewReport,
  onReport,
}: {
  thread: Pick<DirectThread, "guestId" | "nickname" | "role" | "muted">;
  name: string;
  menuWidth?: number;
  blocked: boolean;
  onSetMuted: (guestId: string, muted: boolean) => void;
  onSetBlocked: (guestId: string, blocked: boolean) => void;
  onRemove?: (guestId: string) => void;
  onViewReport?: () => void;
  onReport?: () => void;
}) {
  const { t } = useTranslation();
  const label = t("person.actions", { name });
  const BlockIcon = blocked ? UserCheck : Ban;

  return (
    <ActionMenu label={label} title={label} width={menuWidth}>
      <ActionMenuItem
        aria-label={t(thread.muted ? "dm.unmuteFrom" : "dm.muteFrom", {
          name,
        })}
        onClick={() => onSetMuted(thread.guestId, !thread.muted)}
        className="wrap-anywhere"
      >
        {thread.muted ? (
          <Bell aria-hidden="true" className="h-4 w-4 shrink-0" />
        ) : (
          <BellOff aria-hidden="true" className="h-4 w-4 shrink-0" />
        )}
        {t(thread.muted ? "dm.unmuteAction" : "dm.muteAction")}
      </ActionMenuItem>
      {onViewReport && (
        <ActionMenuItem onClick={onViewReport}>
          <Flag aria-hidden="true" className="size-4" />
          {t("report.view")}
        </ActionMenuItem>
      )}
      {thread.role !== "moderator" && !onViewReport && (
        <ActionMenuItem
          aria-label={t(blocked ? "dm.unblock" : "dm.block", {
            name,
          })}
          onClick={() => onSetBlocked(thread.guestId, !blocked)}
          className="wrap-anywhere"
        >
          <BlockIcon aria-hidden="true" className="h-4 w-4 shrink-0" />
          {t(blocked ? "dm.unblockAction" : "dm.blockAction")}
        </ActionMenuItem>
      )}
      {thread.role !== "moderator" && !onViewReport && onReport && (
        <ActionMenuItem onClick={onReport}>
          <Flag aria-hidden="true" className="size-4" />
          {t("person.report")}
        </ActionMenuItem>
      )}
      {onRemove && (
        <ActionMenuItem onClick={() => onRemove(thread.guestId)}>
          <X aria-hidden="true" className="size-4 shrink-0" />
          {t("dm.removeFromList")}
        </ActionMenuItem>
      )}
    </ActionMenu>
  );
}

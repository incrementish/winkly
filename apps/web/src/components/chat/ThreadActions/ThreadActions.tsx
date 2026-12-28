import {
  Ban,
  Bell,
  Flag,
  ListMinus,
  MoreHorizontal,
  UserRound,
} from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { DirectThread } from "../../../chat/direct";
import { ActionMenu, ActionMenuItem } from "../../ui/ActionMenu/ActionMenu";
import { FavoritePersonAction } from "../../people/PersonActions/PersonActions";
import { ActionMenu as PrototypeActionMenu } from "../../../../components/ui/ActionMenu/ActionMenu";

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
  onViewProfile,
  favorite,
  onFavorite,
  trigger,
  avatar,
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
  onViewProfile?: () => void;
  favorite?: boolean;
  onFavorite?: () => void;
  trigger?: "avatar" | "header";
  avatar?: ReactNode;
}) {
  const { t } = useTranslation();
  const label = t("person.actions", { name });

  const items = (
    <>
      {onViewProfile && (
        <ActionMenuItem onClick={onViewProfile}>
          <UserRound aria-hidden="true" className="size-4" />
          {t("person.viewProfile")}
        </ActionMenuItem>
      )}
      {onFavorite && (
        <FavoritePersonAction
          favorite={Boolean(favorite)}
          unavailable={blocked || Boolean(onViewReport)}
          onClick={onFavorite}
        />
      )}
      {!blocked && !onViewReport && (
        <ActionMenuItem
          aria-label={t(thread.muted ? "dm.unmuteFrom" : "dm.muteFrom", {
            name,
          })}
          onClick={() => onSetMuted(thread.guestId, !thread.muted)}
          className="wrap-anywhere"
        >
          <Bell
            aria-hidden="true"
            size={18}
            fill={thread.muted ? "none" : "currentColor"}
          />
          {t(thread.muted ? "dm.unmuteAction" : "dm.muteAction")}
        </ActionMenuItem>
      )}
      {onRemove && (
        <ActionMenuItem onClick={() => onRemove(thread.guestId)}>
          <ListMinus aria-hidden="true" size={18} />
          {t("dm.removeFromList")}
        </ActionMenuItem>
      )}
      {onViewReport && (
        <ActionMenuItem onClick={onViewReport}>
          <Flag aria-hidden="true" size={18} fill="currentColor" />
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
          <Ban
            aria-hidden="true"
            size={18}
            fill={blocked ? "currentColor" : "none"}
            fillOpacity={0.25}
          />
          {t(blocked ? "dm.unblockAction" : "dm.blockAction")}
        </ActionMenuItem>
      )}
      {thread.role !== "moderator" && !onViewReport && onReport && (
        <ActionMenuItem onClick={onReport}>
          <Flag aria-hidden="true" className="size-4" />
          {t("person.reportPerson")}
        </ActionMenuItem>
      )}
    </>
  );
  return trigger ? (
    <PrototypeActionMenu
      name={name}
      iconButton={trigger === "header"}
      alignEnd={trigger === "header"}
      content={trigger === "avatar" ? avatar : <MoreHorizontal size={22} />}
    >
      {items}
    </PrototypeActionMenu>
  ) : (
    <ActionMenu label={label} title={label} width={menuWidth}>
      {items}
    </ActionMenu>
  );
}

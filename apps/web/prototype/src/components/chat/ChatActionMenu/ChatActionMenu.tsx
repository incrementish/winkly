import type { MouseEventHandler, ReactNode } from "react";
import { Ban, Bell, Flag, ListMinus, Star, UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ActionMenu } from "../../ui/ActionMenu/ActionMenu";
import { MenuAction } from "../../ui/MenuAction/MenuAction";

type MenuTrigger = {
  name: string;
  content: ReactNode;
  listButton?: boolean;
  alignEnd?: boolean;
  tabIndex?: number;
  buttonClassName?: string;
  iconButton?: boolean;
};

type ChatActions = {
  favorite: boolean;
  onFavorite: MouseEventHandler<HTMLButtonElement>;
  notificationsOff: boolean;
  onToggleNotifications?: () => void;
  onRemove?: MouseEventHandler<HTMLButtonElement>;
};

function FavoriteAction({
  favorite,
  onFavorite,
}: Pick<ChatActions, "favorite" | "onFavorite">) {
  const { t } = useTranslation("prototype");
  return (
    <MenuAction
      icon={
        <Star
          size={18}
          aria-hidden="true"
          fill={favorite ? "currentColor" : "none"}
        />
      }
      onClick={onFavorite}
    >
      {t(favorite ? "removeFavorite" : "addFavorite")}
    </MenuAction>
  );
}

function NotificationAction({
  notificationsOff,
  onToggleNotifications,
}: Pick<ChatActions, "notificationsOff" | "onToggleNotifications">) {
  const { t } = useTranslation("prototype");
  if (!onToggleNotifications) return null;
  return (
    <MenuAction
      icon={
        <Bell
          size={18}
          aria-hidden="true"
          fill={notificationsOff ? "none" : "currentColor"}
        />
      }
      onClick={onToggleNotifications}
    >
      {t(notificationsOff ? "turnNotificationsOn" : "turnNotificationsOff")}
    </MenuAction>
  );
}

function RemoveAction({ onRemove }: Pick<ChatActions, "onRemove">) {
  const { t } = useTranslation("prototype");
  if (!onRemove) return null;
  return (
    <MenuAction
      icon={<ListMinus size={18} aria-hidden="true" />}
      onClick={onRemove}
    >
      {t("remove")}
    </MenuAction>
  );
}

export function RoomActionMenu({
  favorite,
  onFavorite,
  notificationsOff,
  onToggleNotifications,
  onRemove,
  extraActions,
  ...trigger
}: MenuTrigger & ChatActions & { extraActions?: ReactNode }) {
  return (
    <ActionMenu {...trigger}>
      <FavoriteAction favorite={favorite} onFavorite={onFavorite} />
      <NotificationAction
        notificationsOff={notificationsOff}
        onToggleNotifications={onToggleNotifications}
      />
      <RemoveAction onRemove={onRemove} />
      {extraActions}
    </ActionMenu>
  );
}

export function PersonActionMenu({
  favorite,
  onFavorite,
  notificationsOff,
  onToggleNotifications,
  onRemove,
  blocked,
  reported,
  onProfile,
  onBlock,
  onReport,
  onViewReport,
  ...trigger
}: MenuTrigger &
  ChatActions & {
    blocked: boolean;
    reported: boolean;
    onProfile: () => void;
    onBlock: MouseEventHandler<HTMLButtonElement>;
    onReport: () => void;
    onViewReport: () => void;
  }) {
  const { t } = useTranslation("prototype");
  return (
    <ActionMenu {...trigger}>
      <MenuAction
        icon={<UserRound size={18} aria-hidden="true" />}
        onClick={onProfile}
      >
        {t("viewProfile")}
      </MenuAction>
      {!blocked && !reported && (
        <>
          <FavoriteAction favorite={favorite} onFavorite={onFavorite} />
          <NotificationAction
            notificationsOff={notificationsOff}
            onToggleNotifications={onToggleNotifications}
          />
        </>
      )}
      <RemoveAction onRemove={onRemove} />
      {reported ? (
        <MenuAction
          icon={<Flag size={18} aria-hidden="true" fill="currentColor" />}
          onClick={onViewReport}
        >
          {t("viewReport")}
        </MenuAction>
      ) : (
        <>
          <MenuAction
            icon={
              <Ban
                size={18}
                aria-hidden="true"
                fill={blocked ? "currentColor" : "none"}
                fillOpacity={0.25}
              />
            }
            onClick={onBlock}
          >
            {t(blocked ? "unblock" : "block")}
          </MenuAction>
          <MenuAction
            icon={<Flag size={18} aria-hidden="true" fill="none" />}
            onClick={onReport}
          >
            {t("reportPerson")}
          </MenuAction>
        </>
      )}
    </ActionMenu>
  );
}

import type { ReactNode } from "react";
import { ArrowLeft, Bell, BellOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FavoriteTag, SafetyTags } from "../../people/PersonTags/PersonTags";
import { IconButton } from "../../ui/IconButton/IconButton";

export function ConversationHeader({
  title,
  roomTitle,
  roomTheme,
  personStatus,
  favorite,
  muted,
  blocked,
  reported,
  searching,
  backToRoom,
  onBack,
  avatar,
  search,
  actions,
}: {
  title: string | undefined;
  roomTitle?: string;
  roomTheme?: string;
  personStatus?: string;
  favorite: boolean;
  muted: boolean;
  blocked: boolean;
  reported: boolean;
  searching: boolean;
  backToRoom: boolean;
  onBack: () => void;
  avatar: ReactNode;
  search: ReactNode;
  actions: ReactNode;
}) {
  const { t } = useTranslation("prototype");
  const isRoom = roomTheme !== undefined;
  return (
    <header
      className={`conversation-header flex min-h-conversation-header items-center gap-inline-loose border-0 border-b border-solid px-inset-wide py-3 shadow-conversation-header chat-mobile:min-h-16 chat-mobile:px-3.5 chat-mobile:py-2.5 ${isRoom ? "border-room-border bg-room-header pr-room-header-end chat-mobile:pr-room-header-end-mobile" : "border-border-divider"} ${searching ? "searching chat-mobile:[&_.avatar]:hidden chat-mobile:[&_.person-avatar-button]:hidden chat-mobile:[&_.header-name]:hidden chat-mobile:[&_.message-search]:w-auto chat-mobile:[&_.message-search]:flex-1" : ""}`}
      data-room-theme={roomTheme}
    >
      <IconButton>
        <button
          type="button"
          className={`back-button ${backToRoom ? "room-back-button" : "hidden chat-mobile:grid"}`}
          onClick={onBack}
          aria-label={t(backToRoom ? "backToRoom" : "backToChats")}
        >
          <ArrowLeft size={22} />
        </button>
      </IconButton>
      {avatar}
      <div className="header-name flex min-w-0 flex-1 flex-col gap-inline-tight">
        <h2
          className={`text-copy ${isRoom ? "room-header-category truncate text-room-accent" : ""}`}
        >
          {title}
        </h2>
        <p className="chat-status flex items-center gap-1.5 text-caption text-text-status">
          {isRoom && (
            <span className="room-header-title min-w-0 truncate">
              {roomTitle}
            </span>
          )}
          {favorite && <FavoriteTag />}
          <span
            role="img"
            className="inline-flex shrink-0"
            aria-label={t(muted ? "notificationsOff" : "notificationsOn")}
            title={t(muted ? "notificationsOff" : "notificationsOn")}
          >
            {muted ? (
              <BellOff size={14} aria-hidden="true" />
            ) : (
              <Bell size={14} aria-hidden="true" />
            )}
          </span>
          {!isRoom && (
            <>
              <SafetyTags blocked={blocked} reported={reported} />
              <span
                className="h-3 w-px bg-status-separator"
                aria-hidden="true"
              />
              <span>{personStatus}</span>
            </>
          )}
        </p>
      </div>
      {search}
      {actions}
    </header>
  );
}

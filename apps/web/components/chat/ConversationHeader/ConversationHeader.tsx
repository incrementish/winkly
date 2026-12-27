import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  FavoriteTag,
  MutedTag,
  SafetyTags,
} from "../../people/PersonTags/PersonTags";
import { IconButton } from "../../ui/IconButton/IconButton";
import { ConversationHeaderFrame } from "./ConversationHeaderFrame";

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
  membersToggle,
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
  onBack?: () => void;
  avatar: ReactNode;
  search: ReactNode;
  actions: ReactNode;
  membersToggle?: ReactNode;
}) {
  const { t } = useTranslation("prototype");
  const isRoom = roomTheme !== undefined;
  return (
    <ConversationHeaderFrame
      roomTheme={roomTheme}
      searching={searching}
      hasMembersToggle={Boolean(membersToggle)}
    >
      {onBack && (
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
      )}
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
          {muted && <MutedTag />}
          {!isRoom && (
            <>
              <SafetyTags blocked={blocked} reported={reported} />
              {(favorite || muted || blocked || reported) && personStatus && (
                <span
                  className="h-3 w-px bg-status-separator"
                  aria-hidden="true"
                />
              )}
              <span>{personStatus}</span>
            </>
          )}
        </p>
      </div>
      {search}
      {actions}
      {membersToggle}
    </ConversationHeaderFrame>
  );
}

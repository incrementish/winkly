import { useContext, useRef, useState, type SubmitEvent } from "react";
import { useTranslation } from "react-i18next";

import type { DirectEntry, DirectMessage, Partner } from "../../../chat/direct";
import { isStatus } from "../../../chat/direct";
import { runs } from "../../../chat/runs";
import type { ActionResult } from "../../../chat/useChat";
import { useComposer } from "../../../chat/useComposer";
import type { TypingApi } from "../../../chat/useTyping";
import { TypingIndicator } from "../TypingIndicator/TypingIndicator";
import { useRetryCountdown } from "../../../chat/useRetryCountdown";
import { focusMessageBox } from "../../../focusMessageBox";
import { ComposerBar } from "../ComposerBar/ComposerBar";
import { MessageLog } from "../MessageLog/MessageLog";
import { ErrorAlert } from "../../ui/ErrorAlert/ErrorAlert";
import { IdleWarning } from "../../notifications/IdleWarning/IdleWarning";
import { MessageGroup, StatusRow } from "../MessageRow/MessageRow";
import {
  useIdentityNames,
  useIdentityProfile,
} from "../../people/Identity/Identity";
import { AvatarIcon } from "../../people/Avatar/Avatar";
import { BackToRoomContext } from "../ChatHeader/ChatHeader";
import { ThreadActions } from "../ThreadActions/ThreadActions";
import { useMemberFeatures } from "../../people/MemberFeatures/MemberFeatures";
import { ConversationHeader } from "../../../../components/chat/ConversationHeader/ConversationHeader";
import { ConversationIntro } from "../../../../components/chat/ConversationIntro/ConversationIntro";
import { MessageSearch } from "../../../../components/chat/MessageSearch/MessageSearch";
import { MessageSearchResults } from "../../../../components/chat/MessageList/MessageList";
import { ConversationNotice } from "../../../../components/chat/ConversationNotice/ConversationNotice";
import { PresenceDot } from "../../../../components/people/Avatar/Avatar";

// What somebody wrote one after another is shown together; a message whose author was banned is on its own.
const entryAuthor = (entry: DirectEntry) =>
  isStatus(entry) || entry.banned ? undefined : entry.fromGuestId;

interface DirectChatProps {
  draftKey?: string;
  partner: Partner & { entries: DirectEntry[] };
  ownGuestIds: string[];
  ownNickname: string;
  // Whether the other person is connected; their current room does not matter.
  present: boolean;
  blocked: boolean;
  // They have blocked the guest: nothing written to them gets through.
  blockedBy: boolean;
  onSend: (text: string) => Promise<ActionResult>;
  onReact: (messageId: string, emoji: string) => void;
  onSetBlocked: (blocked: boolean) => Promise<ActionResult>;
  onViewReport?: () => void;
  onReport: () => void;
  onSetMuted: (guestId: string, muted: boolean) => void;
  onRemove?: (guestId: string) => void;
  onHeaderSetBlocked: (blocked: boolean) => void;
  favorite: boolean;
  muted: boolean;
  idleDeadline: number | null;
  typing?: TypingApi;
  typingBlockedIds?: readonly string[];
  pauseFollowing?: boolean;
  onHoverChange?: (hovering: boolean) => void;
  newMessageCount?: number;
}

export function DirectChat({
  draftKey,
  partner,
  ownGuestIds,
  ownNickname,
  present,
  blocked,
  blockedBy,
  onSend,
  onReact,
  onSetBlocked,
  onViewReport,
  onReport,
  onSetMuted,
  onRemove,
  onHeaderSetBlocked,
  favorite,
  muted,
  idleDeadline,
  typing,
  typingBlockedIds,
  pauseFollowing,
  onHoverChange,
  newMessageCount = 0,
}: DirectChatProps) {
  const { t } = useTranslation();
  const features = useMemberFeatures();
  const names = useIdentityNames();
  const backToRoom = useContext(BackToRoomContext);
  const partnerName = names.label(partner);
  const { openProfile, dialog } = useIdentityProfile({ ...partner, present });
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const query = searchQuery.trim().toLocaleLowerCase();
  const entries = query
    ? partner.entries.filter(
        (entry) =>
          !isStatus(entry) &&
          !entry.banned &&
          entry.text.toLocaleLowerCase().includes(query),
      )
    : partner.entries;
  const composer = useComposer(draftKey);
  const [failure, setFailure] = useState<ActionResult & { ok: false }>();
  const target =
    features?.simulation?.targetFor(partner.guestId) ?? partner.guestId;
  const memberAction = Boolean(features?.canOpenProfile(partner.guestId));
  const notificationsOff =
    muted || Boolean(features?.mutedPeople.includes(target));
  const changeMuted = (guestId: string, next: boolean) => {
    onSetMuted(guestId, next);
    if (memberAction) features?.setMuted(target, next);
  };
  const changeFavorite =
    memberAction && partner.role === "member" && features
      ? () => {
          setFailure(undefined);
          void features
            .request({ action: favorite ? "unfavorite" : "favorite", target })
            .then((result) => {
              if (result.kind !== "ok") throw new Error("unavailable");
              features.refreshFavorites();
            })
            .catch((error: unknown) =>
              setFailure({
                ok: false,
                error: error instanceof Error ? error.message : "unavailable",
              }),
            );
        }
      : undefined;
  useRetryCountdown(failure, setFailure);
  const label = t("dm.title", { name: partnerName });

  async function deliver(value: string): Promise<boolean> {
    const result = await onSend(value);
    setFailure(result.ok ? undefined : result);

    return result.ok;
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    const value = composer.message;
    if (!value) return;

    if (await deliver(value)) composer.clear();
  }

  // Only for undoing a block: blocking itself is in the conversation's header.
  async function unblock() {
    const result = await onSetBlocked(false);
    setFailure(result.ok ? undefined : result);
    // The button that was used is gone; for the keyboard the cursor belongs in the box that opened up.
    if (result.ok) focusMessageBox();
  }

  const waiting =
    failure?.error === "rate_limited" && failure.retryAfterSeconds;
  const avatarActions = (large = false) => (
    <ThreadActions
      thread={{ ...partner, muted: notificationsOff }}
      name={partnerName}
      blocked={blocked}
      onSetMuted={changeMuted}
      favorite={favorite}
      onFavorite={changeFavorite}
      onRemove={
        !favorite && !blocked && !onViewReport && partner.entries.length
          ? onRemove
          : undefined
      }
      onSetBlocked={(_, value) => onHeaderSetBlocked(value)}
      onViewProfile={openProfile}
      onViewReport={onViewReport}
      onReport={onReport}
      trigger="avatar"
      avatar={
        <span
          className={
            large
              ? "relative grid size-avatar-large place-items-center [&_[data-avatar]]:size-avatar-large [&_[data-picture]]:size-avatar-large"
              : "relative grid size-avatar place-items-center [&_[data-avatar]]:size-avatar [&_[data-picture]]:size-avatar"
          }
        >
          <AvatarIcon avatar={partner.avatar} picture={partner.picture} />
          <PresenceDot presence={present ? "online" : "offline"} />
        </span>
      }
    />
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {dialog}
      <div className="chat-header-surface relative z-20 -mx-(--page-gutter) bg-surface-raised">
        <ConversationHeader
          title={partnerName}
          personStatus={[
            partner.role === "moderator" ? t("room.moderatorBadge") : null,
            t(present ? "activeNow" : "offline", { ns: "prototype" }),
          ]
            .filter(Boolean)
            .join(" · ")}
          favorite={favorite}
          muted={notificationsOff}
          blocked={blocked}
          reported={Boolean(onViewReport)}
          searching={searchOpen}
          backToRoom={Boolean(backToRoom)}
          onBack={backToRoom ?? undefined}
          avatar={avatarActions()}
          search={
            <MessageSearch
              open={searchOpen}
              name={partnerName}
              value={searchQuery}
              onChange={setSearchQuery}
              onOpen={() => {
                setSearchOpen(true);
                requestAnimationFrame(() => searchInput.current?.focus());
              }}
              onClose={() => {
                setSearchOpen(false);
                setSearchQuery("");
                requestAnimationFrame(() => searchButton.current?.focus());
              }}
              onDismissEmpty={() => setSearchOpen(false)}
              inputRef={searchInput}
              buttonRef={searchButton}
            />
          }
          actions={
            <ThreadActions
              thread={{ ...partner, muted: notificationsOff }}
              name={partnerName}
              blocked={blocked}
              onSetMuted={changeMuted}
              favorite={favorite}
              onFavorite={changeFavorite}
              onRemove={
                !favorite && !blocked && !onViewReport && partner.entries.length
                  ? onRemove
                  : undefined
              }
              onSetBlocked={(_, value) => onHeaderSetBlocked(value)}
              onViewProfile={openProfile}
              onViewReport={onViewReport}
              onReport={onReport}
              trigger="header"
            />
          }
        />
      </div>
      <MessageLog
        label={label}
        pauseFollowing={pauseFollowing}
        onHoverChange={onHoverChange}
      >
        {query && (
          <li>
            <MessageSearchResults count={entries.length} />
          </li>
        )}
        {!query && partner.entries.length === 0 && (
          <li>
            <ConversationIntro
              avatar={avatarActions(true)}
              name={partnerName}
              description={t("dm.empty")}
            />
          </li>
        )}
        {runs(entries, entryAuthor).map((run) => {
          const first = run[0];

          if (isStatus(first)) {
            return (
              <StatusRow
                key={first.id}
                text={t(`dm.${first.event}`, {
                  name: first.self ? ownNickname : partnerName,
                })}
                sentAt={first.sentAt}
              />
            );
          }

          const messages = run.filter(
            (entry): entry is DirectMessage => !isStatus(entry),
          );

          // Nothing to choose here: the guest is already writing to this person.
          return (
            <MessageGroup
              key={first.id}
              guestId={first.fromGuestId}
              mine={ownGuestIds.includes(first.fromGuestId)}
              nickname={first.fromNickname}
              role={first.fromRole}
              avatar={first.fromAvatar}
              picture={first.fromPicture}
              privateChat
              blocked={!ownGuestIds.includes(first.fromGuestId) && blocked}
              reported={
                !ownGuestIds.includes(first.fromGuestId) &&
                Boolean(onViewReport)
              }
              messages={messages.map((message) => ({
                id: message.id,
                text: message.text,
                sentAt: message.sentAt,
                banned: message.banned,
                reactions: message.reactions,
              }))}
              reactions={
                present && !blocked && !blockedBy
                  ? { ownIds: ownGuestIds, onReact }
                  : undefined
              }
            />
          );
        })}{" "}
      </MessageLog>

      {!present || blocked || blockedBy ? (
        <div className="composer-surface relative z-20 px-0!">
          {idleDeadline != null && <IdleWarning deadline={idleDeadline} />}
          {newMessageCount > 0 && (
            <p role="status" className="text-sm text-neutral-400">
              {t("room.newMessages", { count: newMessageCount })}
            </p>
          )}
          <ErrorAlert
            code={
              failure ? (waiting ? "rate_limited_wait" : failure.error) : null
            }
            values={{ seconds: failure?.retryAfterSeconds, name: partnerName }}
            onDismiss={() => setFailure(undefined)}
          />
          <ConversationNotice
            kind="restriction"
            message={t(
              blocked
                ? onViewReport
                  ? "members.youReported"
                  : "members.youBlocked"
                : blockedBy
                  ? "members.blockedBy"
                  : "dm.away",
              { name: partnerName },
            )}
            description={t("members.messagesUnavailable")}
            action={
              blocked
                ? {
                    id: "unblock-direct",
                    ariaLabel: onViewReport
                      ? t("report.view")
                      : t("dm.unblock", { name: partnerName }),
                    label: t(onViewReport ? "report.view" : "dm.unblockAction"),
                    onClick: () =>
                      onViewReport ? onViewReport() : void unblock(),
                  }
                : undefined
            }
          />
        </div>
      ) : (
        <ComposerBar
          composer={composer}
          id="direct-message"
          typing={
            typing
              ? { update: typing.update, toGuestId: partner.guestId }
              : undefined
          }
          label={t("dm.label", { name: partnerName })}
          placeholder={t("room.messagePlaceholder")}
          disabled={false}
          onSubmit={handleSubmit}
          idleDeadline={idleDeadline}
          alert={
            <ErrorAlert
              code={
                failure ? (waiting ? "rate_limited_wait" : failure.error) : null
              }
              values={{
                seconds: failure?.retryAfterSeconds,
                name: partnerName,
              }}
              onDismiss={() => setFailure(undefined)}
            />
          }
          above={
            <>
              <div className="flex min-h-8 min-w-0 items-center gap-2">
                <div className="min-w-0 flex-1">
                  <TypingIndicator
                    writers={
                      typing?.writers.filter(
                        (writer) => writer.guestId === partner.guestId,
                      ) ?? []
                    }
                    blockedIds={typingBlockedIds}
                  />
                </div>
                {newMessageCount > 0 && (
                  <p
                    role="status"
                    className="shrink-0 text-sm text-neutral-400"
                  >
                    {t("room.newMessages", { count: newMessageCount })}
                  </p>
                )}
              </div>
            </>
          }
        />
      )}
    </div>
  );
}

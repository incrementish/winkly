import clsx from "clsx";
import { memo, useContext, useEffect, useRef, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";

import type { Avatar } from "../chat/avatar";
import { messageParts } from "../chat/gifs";
import type { Reaction } from "../chat/reactions";
import type { Member, Role } from "../chat/useChat";
import type { MessageReport } from "../../../../shared/reportDetails.mjs";
import { NAV_STOP_CLASS, navStop } from "../rowNavigation";
import { AvatarIcon, GenderMark } from "./Avatar";
import { PersonStatusTags } from "./DirectLists";
import { GifImage } from "./GifImage";
import { YouTubeEmbed } from "./YouTubeEmbed";
import { MessageEntry, type ReactionOptions } from "./MessageEntry";
import { MentionedText } from "./Mentions";
import { PrivateMessageTimestamp, Timestamp } from "./Timestamp";
import { hasModeratorStyle, messagePresentation } from "./messagePresentation";
import { MessageEffectsContext } from "./messageEffects";
import { MESSAGE_BUBBLE_TEXT_CLASS } from "../../prototype/src/components/chat/MessageBubble/MessageBubble";
import {
  IdentityName,
  IdentityProfile,
  MessagePersonActions,
  useIdentityActions,
} from "./Identity";

export interface GroupMessage {
  id: string;
  text: string;
  sentAt: string;
  // Its author was banned: the text is gone and a placeholder is shown.
  banned?: boolean;
  reactions?: Reaction[];
  mentions?: Member[];
  report?: MessageReport;
}

// What somebody wrote in a row, in a room or between two people: their name once, the time of the last message, and
// each message in a bubble of its own. What others say sits on the left with their avatar, what the guest says on the
// right; a moderator's words keep their green, bold look either way. Clicking a room message opens its private chat, and
// `nav` makes every message a stop for the arrow keys (see rowNavigation.ts).
function MessageGroupView({
  guestId,
  mine,
  nickname,
  role,
  moderatorStyle,
  avatar,
  picture,
  messages,
  blocked = false,
  favorite = false,
  reported = false,
  gone = false,
  direct,
  privateChat = false,
  onSeen,
  onOpen,
  nav,
  reactions,
  onReport,
  virtualIndex,
  virtualCount,
  virtualMeasure,
  virtualStyle,
}: {
  guestId?: string;
  mine: boolean;
  // Who the click chooses; in a private message that is the other person, not the author.
  nickname: string;
  role: Role;
  moderatorStyle?: boolean;
  avatar: Avatar;
  // The picture of an account, shown where a guest has their avatar's symbol (which then goes beside the name).
  picture?: string;
  messages: GroupMessage[];
  blocked?: boolean;
  favorite?: boolean;
  reported?: boolean;
  // They have left the room; their messages stay, with a dimmed avatar.
  gone?: boolean;
  // A private message among the room's: says who it is to or from, in place of the name.
  direct?: { label: string };
  privateChat?: boolean;
  // The guest has looked at this person's messages (by clicking them or the avatar): whatever was new in what
  // they wrote is not any more.
  onSeen?: () => void;
  onOpen?: () => void;
  // Whether they can be written to now (they are here and nobody has blocked anybody); if not, a click does nothing.
  nav?: { stopId: string | null };
  // Lets the guest react to the messages.
  reactions?: ReactionOptions;
  // Reports one of the messages from its hover bar. Absent where they cannot be reported.
  onReport?: (message: GroupMessage) => void;
  virtualIndex?: number;
  virtualCount?: number;
  virtualMeasure?: (element: HTMLLIElement | null) => void;
  virtualStyle?: CSSProperties;
}) {
  const { t } = useTranslation();
  const person = guestId
    ? { guestId, nickname, role, avatar, picture }
    : undefined;
  const identityActions = useIdentityActions();
  const reportedMessage = onReport
    ? messages.find((message) => message.report)
    : undefined;
  const viewReport =
    reportedMessage && onReport
      ? () => onReport(reportedMessage)
      : reported && person && identityActions?.onViewPersonReport
        ? () => identityActions.onViewPersonReport?.(person)
        : undefined;
  const effects = useContext(MessageEffectsContext);
  const groupRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (groupRef.current) {
      effects?.reveal(
        groupRef.current,
        messages
          .filter((message) => !message.banned)
          .map((message) => message.id),
        mine,
      );
    }
  }, [effects, messages, mine]);
  const moderator = hasModeratorStyle({ role, moderatorStyle });
  const appearance = messagePresentation({ mine, moderator, direct: !!direct });
  const last = messages[messages.length - 1];
  const hasPersonActions = Boolean(person && !mine && identityActions);

  const gifBubble = (url: string) =>
    direct ? (
      <div className={`rounded-2xl p-1 ${appearance.bubble}`}>
        <GifImage url={url} />
      </div>
    ) : (
      <GifImage url={url} />
    );

  const bubbleStyle = clsx(
    appearance.bubble,
    appearance.variant === "sent" && "rounded-br-sm",
    appearance.variant === "received" && "rounded-bl-sm",
  );

  const words = (message: GroupMessage, banned?: boolean) => (
    /* Rendered as text, never as HTML. */
    <p
      className={clsx(
        MESSAGE_BUBBLE_TEXT_CLASS,
        bubbleStyle,
        direct && "py-1",
        direct && banned && "font-semibold italic text-red-400",
      )}
    >
      {banned ? (
        t("room.bannedMessage")
      ) : (
        <MentionedText
          text={message.text}
          onDark={mine}
          people={message.mentions}
        />
      )}
    </p>
  );

  const bubble = (message: GroupMessage) => {
    if (message.banned) return words(message, true);

    const parts = messageParts(message.text);

    if (!parts.some((part) => part.gif || part.youtube)) return words(message);
    const single = parts.length === 1 ? parts[0] : undefined;
    if (single?.gif) return gifBubble(single.gif);
    if (single?.youtube)
      return (
        <div
          className={clsx(
            "w-80 max-w-full rounded-md",
            direct && `p-1 ${appearance.bubble}`,
          )}
        >
          <YouTubeEmbed url={single.youtube} />
        </div>
      );

    return (
      <div
        className={clsx(
          "flex max-w-full flex-col items-start gap-1 rounded-2xl p-1",
          bubbleStyle,
        )}
      >
        {parts.map((part, index) =>
          part.gif ? (
            <GifImage key={index} url={part.gif} />
          ) : part.youtube ? (
            <div key={index} className="w-80 max-w-full">
              <YouTubeEmbed url={part.youtube} />
            </div>
          ) : part.text.trim() ? (
            <p
              key={index}
              className="max-w-full whitespace-pre-wrap wrap-anywhere px-2 py-1"
            >
              <MentionedText
                text={part.text}
                onDark={mine}
                people={message.mentions}
              />
            </p>
          ) : null,
        )}
      </div>
    );
  };
  return (
    <li
      ref={(element) => {
        groupRef.current = element;
        virtualMeasure?.(element);
      }}
      data-index={virtualIndex}
      aria-posinset={virtualIndex === undefined ? undefined : virtualIndex + 1}
      aria-setsize={virtualCount}
      style={virtualStyle}
      data-side={appearance.side}
      data-message-variant={appearance.variant}
      {...(direct ? { "data-kind": "direct" } : {})}
      className={clsx(
        "@container -mx-2 flex min-w-0 items-start gap-2 rounded-lg px-2 py-1",
        mine && "flex-row-reverse",
      )}
    >
      {!mine && !privateChat && (
        <span aria-hidden="true" className="w-9 shrink-0" />
      )}
      <div
        className={clsx(
          "flex min-w-0 max-w-[80%] flex-col gap-1",
          mine ? "items-end" : "items-start",
        )}
      >
        {!privateChat && (
          <div className="flex max-w-full flex-wrap items-center gap-2 px-3 text-xs">
            {/* What the guest wrote needs no name, as in Teams; a private message still says who it is to. */}
            {(!mine || direct) && (
              <span
                className={`${
                  direct
                    ? "font-semibold"
                    : moderator
                      ? "font-bold"
                      : "font-semibold"
                } ${appearance.label}`}
              >
                {direct ? (
                  direct.label
                ) : person ? (
                  <IdentityName person={person} />
                ) : (
                  nickname
                )}
              </span>
            )}
            {(!mine || direct) && (
              <GenderMark avatar={avatar} picture={picture} />
            )}
            <PersonStatusTags
              favorite={favorite}
              blocked={blocked}
              reported={reported || !!reportedMessage}
              onViewReport={viewReport}
              reportTitle={reportedMessage ? t("report.reported") : undefined}
            />
            {!direct && moderator && (
              <span className="rounded bg-green-500/20 px-1.5 py-0.5 font-semibold uppercase text-green-300">
                {t("room.moderatorBadge")}
              </span>
            )}
            {last && (
              <Timestamp sentAt={last.sentAt} className="text-neutral-500" />
            )}
          </div>
        )}
        {messages.map((message, index) => {
          const stop = nav
            ? navStop(message.id, message.id === nav.stopId)
            : privateChat
              ? navStop(message.id, true)
              : undefined;
          const reactable = reactions && !message.banned;
          const hasGif =
            !message.banned &&
            messageParts(message.text).some((part) => part.gif);
          const shortcuts = [
            ...(reactable && !mine ? ["R"] : []),
            ...(hasGif ? ["P"] : []),
          ];
          const keyShortcut =
            shortcuts.length > 0
              ? { "aria-keyshortcuts": shortcuts.join(" ") }
              : {};

          return (
            <MessageEntry
              key={message.id}
              id={message.id}
              mine={mine}
              barOverTimestamp={privateChat}
              reactions={reactable ? reactions : undefined}
              reacted={message.reactions ?? []}
              onReport={onReport && !mine ? () => onReport(message) : undefined}
              reported={!!message.report}
              actions={
                hasPersonActions && person ? (
                  <MessagePersonActions
                    person={person}
                    present={!gone}
                    favorite={favorite}
                    unavailable={blocked || reported}
                    reported={reported}
                    messageReported={!!message.report}
                    onReport={onReport ? () => onReport(message) : undefined}
                  />
                ) : undefined
              }
            >
              <div className={clsx("relative", privateChat && "pt-4")}>
                {!privateChat && !mine && index === messages.length - 1 && (
                  <span
                    data-message-avatar
                    onClick={onSeen}
                    className="absolute bottom-0 right-full mr-2 flex"
                  >
                    {person ? (
                      <IdentityProfile person={person} tabIndex={-1}>
                        <AvatarIcon
                          avatar={avatar}
                          picture={picture}
                          moderator={moderator}
                          dimmed={gone}
                        />
                      </IdentityProfile>
                    ) : (
                      <AvatarIcon
                        avatar={avatar}
                        picture={picture}
                        moderator={moderator}
                        dimmed={gone}
                      />
                    )}
                  </span>
                )}
                <div
                  data-message-id={message.id}
                  {...stop}
                  {...keyShortcut}
                  onClick={(event) => {
                    onSeen?.();
                    if (
                      !message.banned &&
                      !(event.target as HTMLElement).closest(
                        "button, a, input, select, textarea, [role=button]",
                      )
                    )
                      onOpen?.();
                  }}
                  onKeyDown={(event) => {
                    if (
                      onOpen &&
                      !message.banned &&
                      event.target === event.currentTarget &&
                      (event.key === "Enter" || event.key === " ")
                    ) {
                      event.preventDefault();
                      onSeen?.();
                      onOpen();
                    }
                  }}
                  className={clsx(
                    "max-w-full rounded-2xl",
                    onOpen &&
                      !message.banned &&
                      "cursor-pointer hover:brightness-125 focus-visible:brightness-125 motion-safe:transition-[filter]",
                    stop && NAV_STOP_CLASS,
                  )}
                >
                  {bubble(message)}
                </div>
                {privateChat && (
                  <PrivateMessageTimestamp
                    sentAt={message.sentAt}
                    mine={mine}
                  />
                )}
              </div>
            </MessageEntry>
          );
        })}
      </div>
    </li>
  );
}
// Whether two things are the same as far as what is drawn goes: functions are not compared (see ChatRoom, which gives
// the rows ones that always do the current thing), everything else is, down to the last field.
function sameLook(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === "function" && typeof b === "function") return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;

  const keys = Object.keys(a);

  if (keys.length !== Object.keys(b).length) return false;

  return keys.every(
    (key) =>
      key in b &&
      sameLook(
        (a as Record<string, unknown>)[key],
        (b as Record<string, unknown>)[key],
      ),
  );
}

// A group is only drawn again when something about it changed: a busy room would otherwise draw every message again for
// each new one.
export const MessageGroup = memo(MessageGroupView, sameLook);

// Something that happened rather than something said, so it looks different from a message.
export function StatusRow({
  text,
  sentAt,
  virtualIndex,
  virtualCount,
  virtualMeasure,
  virtualStyle,
}: {
  text: string;
  sentAt?: string;
  virtualIndex?: number;
  virtualCount?: number;
  virtualMeasure?: (element: HTMLLIElement | null) => void;
  virtualStyle?: CSSProperties;
}) {
  return (
    <li
      ref={virtualMeasure}
      data-index={virtualIndex}
      aria-posinset={virtualIndex === undefined ? undefined : virtualIndex + 1}
      aria-setsize={virtualCount}
      style={virtualStyle}
      data-kind="status"
      className="flex items-center justify-center gap-2 text-xs"
    >
      <span className="rounded-full bg-neutral-500/15 px-3 py-1 text-neutral-300">
        {text}
      </span>
      {sentAt && <Timestamp sentAt={sentAt} className="text-neutral-500" />}
    </li>
  );
}

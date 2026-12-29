import clsx from "clsx";
import {
  Fragment,
  memo,
  useContext,
  useEffect,
  useId,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";

import { parseAvatar, type Avatar } from "../../../chat/avatar";
import { messageParts } from "../../../chat/gifs";
import type { Reaction } from "../../../chat/reactions";
import type { Quote } from "../../../chat/types";
import type { Member, Role } from "../../../chat/useChat";
import type { MessageReport } from "../../../../../../shared/reportDetails.mjs";
import { revealMessage } from "../../../messageNavigation";
import { NAV_STOP_CLASS, navStop } from "../../../rowNavigation";
import { AvatarIcon, GenderMark } from "../../people/Avatar/Avatar";
import { PersonStatusTags } from "../DirectLists/DirectLists";
import { GifImage } from "../../media/GifImage/GifImage";
import { YouTubeEmbed } from "../../media/YouTubeEmbed/YouTubeEmbed";
import {
  MessageEntry,
  type ReactionOptions,
} from "../MessageEntry/MessageEntry";
import { MentionedText } from "../../people/Mentions/Mentions";
import { AbsoluteTimestamp } from "../../ui/Timestamp/Timestamp";
import {
  hasModeratorStyle,
  messagePresentation,
} from "../../messagePresentation";
import { MessageEffectsContext } from "../../messageEffects";
import { MESSAGE_BUBBLE_TEXT_CLASS } from "../../../../components/chat/MessageBubble/MessageBubble";
import { MessageRow as PrototypeMessageRow } from "../../../../components/chat/MessageRow/MessageRow";
import { MessageQuote } from "../../../../components/chat/MessageQuote/MessageQuote";
import {
  IdentityName,
  IdentityProfile,
  MessagePersonActions,
  useIdentityActions,
} from "../../people/Identity/Identity";

export interface GroupMessage {
  id: string;
  text: string;
  sentAt: string;
  // Its author was banned: the text is gone and a placeholder is shown.
  banned?: boolean;
  reactions?: Reaction[];
  mentions?: Member[];
  report?: MessageReport;
  replyTo?: Quote;
}

// The message a reply answers, in short: media is named rather than shown.
export function QuotedMessage({
  quote,
}: {
  quote: Pick<Quote, "nickname" | "text" | "avatar" | "picture">;
}) {
  return (
    <MessageQuote
      author={quote.nickname}
      avatar={
        <AvatarIcon
          avatar={parseAvatar(quote.avatar)}
          picture={quote.picture}
          titled={false}
          fill
        />
      }
    >
      {messageParts(quote.text).map((part, index) => (
        <Fragment key={index}>
          {part.gif ? "GIF " : part.youtube ? "YouTube " : part.text}
        </Fragment>
      ))}
    </MessageQuote>
  );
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
  onReply,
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
  // Starts a reply to one of the messages. Absent where they cannot be replied to.
  onReply?: (message: GroupMessage) => void;
  virtualIndex?: number;
  virtualCount?: number;
  virtualMeasure?: (element: HTMLLIElement | null) => void;
  virtualStyle?: CSSProperties;
}) {
  const { t } = useTranslation();
  const timePrefix = useId();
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
  const hasPersonActions = Boolean(person && !mine && identityActions);

  const gifBubble = (url: string) =>
    direct ? (
      <div className={`rounded-2xl p-1 ${appearance.bubble}`}>
        <GifImage url={url} />
      </div>
    ) : (
      <GifImage url={url} />
    );

  const bubbleStyle = appearance.bubble;

  // What a reply answers, above its own words; a click goes to the original if it is still in the log.
  const quoted = ({ replyTo }: GroupMessage) =>
    replyTo && (
      <button
        type="button"
        data-quote
        tabIndex={-1}
        className="block max-w-full cursor-pointer rounded-lg border-0 bg-transparent p-0 text-inherit focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-indigo-400"
        onClick={() =>
          revealMessage(document, replyTo.id, (element) => {
            element.scrollIntoView({ block: "center" });
            element.focus();
          })
        }
      >
        <QuotedMessage quote={replyTo} />
      </button>
    );

  const words = (message: GroupMessage, banned?: boolean) => (
    /* Rendered as text, never as HTML. */
    <p
      className={clsx(
        "bubble",
        MESSAGE_BUBBLE_TEXT_CLASS,
        bubbleStyle,
        direct && "py-1",
        direct && banned && "font-semibold italic text-red-400",
      )}
    >
      {banned ? (
        t("room.bannedMessage")
      ) : (
        <>
          {quoted(message)}
          <MentionedText
            text={message.text}
            onDark={mine}
            people={message.mentions}
          />
        </>
      )}
    </p>
  );

  // Media that stands without a bubble of its own has the quote above it.
  const withQuote = (message: GroupMessage, media: ReactNode) =>
    message.replyTo ? (
      <div className="flex max-w-full flex-col items-start">
        {quoted(message)}
        {media}
      </div>
    ) : (
      media
    );

  const bubble = (message: GroupMessage) => {
    if (message.banned) return words(message, true);

    const parts = messageParts(message.text);

    if (!parts.some((part) => part.gif || part.youtube)) return words(message);
    const single = parts.length === 1 ? parts[0] : undefined;
    if (single?.gif) return withQuote(message, gifBubble(single.gif));
    if (single?.youtube)
      return withQuote(
        message,
        <div
          className={clsx(
            "w-80 max-w-full rounded-md",
            direct && `p-1 ${appearance.bubble}`,
          )}
        >
          <YouTubeEmbed url={single.youtube} />
        </div>,
      );

    return (
      <div
        className={clsx(
          "flex max-w-full flex-col items-start gap-1 rounded-2xl p-1",
          bubbleStyle,
        )}
      >
        {quoted(message)}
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
      className="@container flow-root min-w-0"
    >
      {messages.map((message, index) => {
        const timeId = `${timePrefix}-${index}`;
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
          <PrototypeMessageRow
            key={message.id}
            own={mine}
            continuation={index > 0}
            hasNext={index < messages.length - 1}
            avatar={
              !mine && (
                <span
                  data-message-avatar
                  className="person-avatar-button flex shrink-0"
                  onClick={onSeen}
                  onKeyDown={(event) => {
                    if (
                      event.altKey ||
                      event.ctrlKey ||
                      event.metaKey ||
                      (event.shiftKey && event.key !== "Tab") ||
                      (event.key !== "ArrowRight" &&
                        event.key !== "Escape" &&
                        event.key !== "Tab") ||
                      event.target !==
                        event.currentTarget.querySelector("button")
                    )
                      return;
                    const id = event.currentTarget.dataset.navAvatarOrigin;
                    const stop = Array.from(
                      groupRef.current?.querySelectorAll<HTMLElement>(
                        "[data-nav-id]",
                      ) ?? [],
                    ).find((element) => element.dataset.navId === id);
                    if (stop) {
                      if (event.key !== "Tab") {
                        event.preventDefault();
                        event.stopPropagation();
                      }
                      stop.focus();
                    }
                  }}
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
              )
            }
            sender={
              !privateChat && index === 0 && (!mine || direct) ? (
                <>
                  <span
                    className={clsx(moderator && "font-bold", appearance.label)}
                  >
                    {direct ? (
                      direct.label
                    ) : person ? (
                      <IdentityName person={person} />
                    ) : (
                      nickname
                    )}
                  </span>
                  <GenderMark avatar={avatar} picture={picture} />
                  <PersonStatusTags
                    compact
                    favorite={favorite}
                    blocked={blocked}
                    reported={reported || !!reportedMessage}
                    onViewReport={viewReport}
                    reportTitle={
                      reportedMessage ? t("report.reported") : undefined
                    }
                  />
                  {!direct && moderator && (
                    <span className="font-semibold uppercase text-green-300">
                      {t("room.moderatorBadge")}
                    </span>
                  )}
                </>
              ) : undefined
            }
          >
            <MessageEntry
              id={message.id}
              mine={mine}
              sentAt={message.sentAt}
              timeId={timeId}
              reactions={reactable ? reactions : undefined}
              reacted={message.reactions ?? []}
              onReport={onReport && !mine ? () => onReport(message) : undefined}
              onReply={
                onReply && !message.banned ? () => onReply(message) : undefined
              }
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
              <div className="relative">
                <div
                  data-message-id={message.id}
                  {...stop}
                  {...keyShortcut}
                  aria-describedby={timeId}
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
                      event.target === event.currentTarget &&
                      event.key === "ArrowLeft" &&
                      !event.altKey &&
                      !event.ctrlKey &&
                      !event.metaKey &&
                      !event.shiftKey
                    ) {
                      const avatar =
                        groupRef.current?.querySelector<HTMLElement>(
                          "[data-message-avatar]",
                        );
                      const button = avatar?.querySelector<HTMLButtonElement>(
                        "button:not(:disabled)",
                      );
                      if (avatar && button) {
                        event.preventDefault();
                        event.stopPropagation();
                        avatar.dataset.navAvatarOrigin = message.id;
                        button.focus();
                        return;
                      }
                    }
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
              </div>
            </MessageEntry>
          </PrototypeMessageRow>
        );
      })}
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
      {sentAt && (
        <AbsoluteTimestamp sentAt={sentAt} className="text-neutral-500" />
      )}
    </li>
  );
}

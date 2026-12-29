import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { Flag, Reply, SmilePlus } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from "react";
import { useTranslation } from "react-i18next";

import { QUICK_REACTIONS, type Reaction } from "../../../chat/reactions";
import { onMessageKey } from "../../../messageKeys";
import { isTouchScreen } from "../../../touch";
import { PANEL_HEIGHT, PANEL_SURFACE } from "../../dropdown";
import { EmojiPane } from "../../media/EmojiPane/EmojiPane";
import { FocusSearch } from "../../ui/FocusSearch/FocusSearch";
import { ReturnFocus, useSharedRef } from "../../ui/ReturnFocus/ReturnFocus";
import { useReactionFollow } from "../../useReactionFollow";
import { MessageActionsFrame } from "../../../../components/chat/MessageActions/MessageActionsFrame";
import { AbsoluteTimestamp } from "../../ui/Timestamp/Timestamp";

export interface ReactionOptions {
  // Every id this guest has had, to tell which reactions are theirs.
  ownIds: string[];
  onReact: (messageId: string, emoji: string) => void;
}

const NAMES_SHOWN = 10;

// How long a finger must rest on a message to bring up its reactions, and how far it may drift meanwhile.
const LONG_PRESS_MS = 450;
const LONG_PRESS_SLOP_PX = 10;

const names = (reaction: Reaction) => {
  const shown = reaction.users
    .slice(0, NAMES_SHOWN)
    .map((user) => user.nickname);
  const more = reaction.users.length - shown.length;

  return more > 0 ? `${shown.join(", ")} +${more}` : shown.join(", ");
};

// The button that opens the grid of every emoji one can react with.
function AddReaction({
  onPick,
  buttonRef,
  className,
}: {
  onPick: (emoji: string) => void;
  buttonRef?: Ref<HTMLButtonElement>;
  className: string;
}) {
  const { t } = useTranslation();
  const [button, setButton] = useSharedRef(buttonRef);

  return (
    <Popover className="flex">
      <PopoverButton
        ref={setButton}
        title={t("reactions.add")}
        aria-label={t("reactions.add")}
        tabIndex={-1}
        className={className}
      >
        <SmilePlus aria-hidden className="size-4" />
      </PopoverButton>
      <PopoverPanel
        data-message-reaction-panel
        role="dialog"
        aria-label={t("reactions.add")}
        anchor={{ to: "top start", gap: 6, padding: 16 }}
        focus={!isTouchScreen()}
        className={`picker z-40 flex ${PANEL_HEIGHT} w-[min(22rem,calc(100vw-2rem))] flex-col ${PANEL_SURFACE}`}
      >
        {({ close }) => (
          <>
            <ReturnFocus to={button} />
            <FocusSearch />
            <EmojiPane
              onPick={(emoji) => {
                onPick(emoji);
                close();
              }}
            />
          </>
        )}
      </PopoverPanel>
    </Popover>
  );
}

// With the arrow-key stop of a message focused, P plays or stops its GIF: that button is not a tab stop of its own, so
// that Tab does not walk through every GIF in the room.
function toggleGifOnP(event: KeyboardEvent<HTMLElement>) {
  if (!(event.target as HTMLElement).dataset.navId) return;
  if (event.key.toLowerCase() !== "p") return;
  if (event.altKey || event.ctrlKey || event.metaKey) return;

  const toggle =
    event.currentTarget.querySelector<HTMLElement>("[data-gif-toggle]");

  if (toggle) {
    event.preventDefault();
    toggle.click();
  }
}

// One message in a group, with what lets the guest react to it as in Teams: a bar when it is hovered or focused, with
// quick reactions, a button to add another, and a report button; under it each
// emoji it has been given (a click joins or leaves) beside a small button to add another. With the arrow-key stop
// focused, R opens the full grid and the menu key opens the report dialog. A guest's own messages only show what others added.
export function MessageEntry({
  id,
  mine,
  sentAt,
  timeId,
  timestampTitle,
  reactions,
  reacted,
  onReport,
  onReply,
  reported = false,
  actions,
  showBar = true,
  children,
}: {
  id: string;
  mine: boolean;
  sentAt: string;
  timeId: string;
  timestampTitle?: string;
  // Absent where messages cannot be reacted to.
  reactions?: ReactionOptions;
  reacted: Reaction[];
  // Absent where messages cannot be reported.
  onReport?: () => void;
  // Absent where messages cannot be replied to.
  onReply?: () => void;
  reported?: boolean;
  actions?: ReactNode;
  showBar?: boolean;
  // The bubble and whatever makes it clickable or focusable.
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const addRef = useRef<HTMLButtonElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const followReaction = useReactionFollow(
    wrapperRef,
    reacted,
    reactions?.ownIds ?? [],
  );
  const pillRef = useRef<HTMLDivElement>(null);
  const pressTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pressStart = useRef({ x: 0, y: 0 });
  // The finger that held the message is about to lift: that click must not also choose the person.
  const held = useRef(false);
  // Touch screens have no hover, so a long press shows the bar instead.
  const [barHeld, setBarHeld] = useState(false);

  useEffect(() => {
    if (!barHeld) return;

    const dismiss = (event: Event) => {
      if (!wrapperRef.current?.contains(event.target as Node))
        setBarHeld(false);
    };

    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [barHeld]);

  useEffect(() => () => clearTimeout(pressTimer.current), []);

  const canReact = !!reactions && !mine;

  const chipLabel = (reaction: Reaction) =>
    t("reactions.chip", {
      emoji: reaction.emoji,
      count: reaction.users.length,
      names: names(reaction),
    });
  const chipContent = (reaction: Reaction) => (
    <>
      <span aria-hidden className="text-sm">
        {reaction.emoji}
      </span>
      {reaction.users.length > 1 && (
        <span aria-hidden>{reaction.users.length}</span>
      )}
    </>
  );
  const readOnlyChips = !canReact && reacted.length > 0 && (
    <div
      className={`message-reactions relative -mt-2 flex flex-wrap gap-0.5 ${mine ? "justify-end pr-2" : "justify-start pl-2"}`}
    >
      {reacted.map((reaction) => (
        <span
          key={reaction.emoji}
          role="img"
          title={names(reaction)}
          aria-label={chipLabel(reaction)}
          className={`flex h-6 items-center justify-center gap-1 rounded-full bg-surface-base text-xs ${reaction.users.length > 1 ? "min-w-6 px-1" : "w-6"}`}
        >
          {chipContent(reaction)}
        </span>
      ))}
    </div>
  );

  const ownIds = reactions?.ownIds ?? [];
  const isMine = (reaction: Reaction) =>
    reaction.users.some((user) => ownIds.includes(user.guestId));
  const mineOf = (emoji: string) => {
    const reaction = reacted.find((candidate) => candidate.emoji === emoji);
    return reaction ? isMine(reaction) : false;
  };
  const pick = (emoji: string) => {
    followReaction(emoji);
    reactions?.onReact(id, emoji);
  };

  const cancelPress = () => clearTimeout(pressTimer.current);

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    held.current = false;
    if (!showBar || event.pointerType === "mouse") return;

    pressStart.current = { x: event.clientX, y: event.clientY };
    cancelPress();
    pressTimer.current = setTimeout(() => {
      held.current = true;
      setBarHeld(true);
    }, LONG_PRESS_MS);
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const { x, y } = pressStart.current;

    if (Math.hypot(event.clientX - x, event.clientY - y) > LONG_PRESS_SLOP_PX) {
      cancelPress();
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (onMessageKey(event, setBarHeld)) return;
    if (!(event.target as HTMLElement).dataset.navId) return;

    if (
      showBar &&
      canReact &&
      event.key.toLowerCase() === "r" &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      event.preventDefault();
      setBarHeld(true);
      addRef.current?.click();
    } else if (
      showBar &&
      !mine &&
      onReport &&
      (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10"))
    ) {
      event.preventDefault();
      setBarHeld(true);
      onReport();
    } else {
      toggleGifOnP(event);
    }
  };

  // Fits the bar inside the window and any ancestor that clips horizontal overflow.
  const fitBar = () => {
    requestAnimationFrame(() => {
      const pill = pillRef.current;

      if (!pill) return;
      pill.style.transform = "";
      pill.style.maxWidth = "";
      let left = 8;
      const viewportWidth =
        document.documentElement.clientWidth || window.innerWidth;
      let right = viewportWidth - 8;

      for (
        let ancestor = pill.parentElement;
        ancestor;
        ancestor = ancestor.parentElement
      ) {
        const overflowX = getComputedStyle(ancestor).overflowX;

        if (!["auto", "clip", "hidden", "scroll"].includes(overflowX)) continue;

        const bounds = ancestor.getBoundingClientRect();
        left = Math.max(left, bounds.left + ancestor.clientLeft + 8);
        right = Math.min(
          right,
          bounds.left + ancestor.clientLeft + ancestor.clientWidth - 8,
        );
      }

      if (right <= left) return;
      pill.style.maxWidth = `${right - left}px`;
      const rect = pill.getBoundingClientRect();
      let shift = 0;

      if (rect.right > right) shift = right - rect.right;
      if (rect.left + shift < left) shift = left - rect.left;
      if (shift) pill.style.transform = `translateX(${shift}px)`;
    });
  };

  return (
    <div
      ref={wrapperRef}
      data-message
      className="group/message relative flex max-w-full flex-col [@media(hover:none)]:[-webkit-touch-callout:none]"
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        // Focus going to another part of the page ends the bar's being held; to a menu or panel opened from it, or nowhere
        // yet, does not.
        const next = event.relatedTarget;

        if (
          barHeld &&
          next instanceof HTMLElement &&
          !wrapperRef.current?.contains(next) &&
          !next.closest('[role="menu"], [role="dialog"]')
        ) {
          setBarHeld(false);
        }
      }}
      onPointerEnter={fitBar}
      onFocus={fitBar}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={cancelPress}
      onPointerCancel={cancelPress}
      onContextMenu={(event) => {
        if (held.current) event.preventDefault();
      }}
      onClickCapture={(event) => {
        if (!held.current) return;
        held.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <div className="relative max-w-full">
        <div className="relative">{children}</div>
        {/* The padding below the bar keeps the pointer inside the message while it moves up to the bar. */}
        {showBar && (
          <div
            data-bar
            data-held={barHeld || undefined}
            className={`pointer-events-none absolute inset-x-0 bottom-full z-20 hidden ${mine ? "justify-end" : "justify-end-safe"} group-has-[:focus-visible]/message:flex group-[:hover:not(:has([data-message-avatar]:hover))]/message:flex has-[[data-open]]:flex data-[held]:flex`}
          >
            <div
              ref={pillRef}
              className="pointer-events-auto w-max shrink-0 pb-1.5"
            >
              <MessageActionsFrame
                positioned={false}
                timeId={timeId}
                time={
                  <AbsoluteTimestamp sentAt={sentAt} title={timestampTitle} />
                }
                label={t("messageReactionsActions")}
              >
                {!mine && (canReact || onReply || onReport || actions) && (
                  <>
                    {canReact && (
                      <>
                        {QUICK_REACTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            tabIndex={-1}
                            title={t("reactions.react", { emoji })}
                            aria-label={t("reactions.react", { emoji })}
                            aria-pressed={mineOf(emoji)}
                            onClick={() => {
                              pick(emoji);
                              setBarHeld(false);
                            }}
                            className="grid size-reaction-button shrink-0 place-items-center rounded-full text-reaction! outline-none hover:bg-surface-selected focus-visible:outline-2 focus-visible:outline-indigo-400 aria-pressed:bg-surface-selected"
                          >
                            {emoji}
                          </button>
                        ))}
                        <AddReaction
                          onPick={pick}
                          buttonRef={addRef}
                          className="grid size-reaction-button shrink-0 place-items-center rounded-full text-text-reaction-icon outline-none hover:bg-surface-selected focus-visible:outline-2 focus-visible:outline-indigo-400"
                        />
                      </>
                    )}
                    {onReply && (
                      <button
                        type="button"
                        tabIndex={-1}
                        title={t("room.reply")}
                        aria-label={t("room.reply")}
                        onClick={() => {
                          setBarHeld(false);
                          onReply();
                        }}
                        className="grid size-reaction-button shrink-0 place-items-center rounded-full text-text-reaction-icon outline-none hover:bg-surface-selected focus-visible:outline-2 focus-visible:outline-indigo-400"
                      >
                        <Reply aria-hidden="true" size={18} />
                      </button>
                    )}
                    {onReport && (
                      <button
                        type="button"
                        tabIndex={-1}
                        title={t(
                          reported ? "report.reported" : "person.report",
                        )}
                        aria-label={t(
                          reported ? "report.reported" : "person.report",
                        )}
                        onClick={() => {
                          onReport();
                          if (
                            document.documentElement.hasAttribute(
                              "data-pointer",
                            )
                          )
                            setBarHeld(false);
                        }}
                        className="grid size-reaction-button shrink-0 place-items-center rounded-full text-text-reaction-icon outline-none hover:bg-surface-selected focus-visible:outline-2 focus-visible:outline-indigo-400"
                      >
                        <Flag aria-hidden="true" size={18} />
                      </button>
                    )}
                    {actions}
                  </>
                )}
              </MessageActionsFrame>
            </div>
          </div>
        )}
      </div>
      {readOnlyChips}
      {canReact && reacted.length > 0 && (
        <div className="message-reactions relative -mt-2 flex flex-wrap justify-end gap-0.5 pr-2">
          {reacted.map((reaction) => (
            <button
              key={reaction.emoji}
              type="button"
              data-chip
              title={names(reaction)}
              aria-label={chipLabel(reaction)}
              aria-pressed={isMine(reaction)}
              tabIndex={-1}
              onClick={() => pick(reaction.emoji)}
              className={`flex h-6 items-center justify-center gap-1 rounded-full text-xs focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-indigo-400 ${reaction.users.length > 1 ? "min-w-6 px-1" : "w-6"} ${
                isMine(reaction)
                  ? "bg-surface-base text-indigo-100"
                  : "bg-surface-base text-neutral-300 hover:bg-surface-selected"
              }`}
            >
              {chipContent(reaction)}
            </button>
          ))}
          <AddReaction
            onPick={pick}
            className="grid size-6 place-items-center rounded-full bg-surface-base text-neutral-400 hover:bg-surface-selected"
          />
        </div>
      )}
    </div>
  );
}

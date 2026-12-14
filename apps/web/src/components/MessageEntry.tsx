import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { SmilePlus, TriangleAlert } from "lucide-react";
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

import { QUICK_REACTIONS, type Reaction } from "../chat/reactions";
import { onMessageKey } from "../messageKeys";
import { isTouchScreen } from "../touch";
import { PANEL_HEIGHT, PANEL_SURFACE } from "./dropdown";
import { EmojiPane } from "./EmojiPane";
import { FocusSearch } from "./FocusSearch";
import { ReturnFocus, useSharedRef } from "./ReturnFocus";
import { useReactionFollow } from "./useReactionFollow";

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
        className={`picker z-40 flex ${PANEL_HEIGHT} w-[min(22rem,calc(100vw-2rem))] flex-col p-3 ${PANEL_SURFACE}`}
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
  reactions,
  reacted,
  onReport,
  reported = false,
  info,
  actions,
  children,
}: {
  id: string;
  mine: boolean;
  // Absent where messages cannot be reacted to.
  reactions?: ReactionOptions;
  reacted: Reaction[];
  // Absent where messages cannot be reported.
  onReport?: () => void;
  reported?: boolean;
  // Shown at the start of the hover bar, like when the message goes away.
  info?: ReactNode;
  actions?: ReactNode;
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
  // What others gave to the guest's own message, which the guest cannot add to.
  const readOnlyChips = reactions && !canReact && reacted.length > 0 && (
    <div className="mt-1 flex flex-wrap items-center justify-end gap-1">
      {reacted.map((reaction) => (
        <span
          key={reaction.emoji}
          role="img"
          title={names(reaction)}
          aria-label={chipLabel(reaction)}
          className={`flex h-6 items-center justify-center gap-1 rounded-full border border-neutral-700 bg-neutral-800 text-xs text-neutral-300 ${reaction.users.length > 1 ? "min-w-7 px-2" : "w-7"}`}
        >
          {chipContent(reaction)}
        </span>
      ))}
    </div>
  );

  if (!canReact && !onReport && !info && !actions) {
    if (!reactions) {
      return (
        <div
          data-message
          className="relative max-w-full"
          onKeyDown={(event) => {
            if (!onMessageKey(event)) toggleGifOnP(event);
          }}
        >
          {children}
        </div>
      );
    }

    return (
      <div
        data-message
        className="relative flex max-w-full flex-col"
        onKeyDown={(event) => {
          if (!onMessageKey(event)) toggleGifOnP(event);
        }}
      >
        {children}
        {readOnlyChips}
      </div>
    );
  }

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
    if (event.pointerType === "mouse") return;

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
        <div
          data-bar
          data-held={barHeld || undefined}
          className={`pointer-events-none absolute inset-x-0 bottom-full z-20 hidden ${mine ? "justify-end" : "justify-end-safe"} group-has-[:focus-visible]/message:flex group-[:hover:not(:has([data-message-avatar]:hover))]/message:flex has-[[data-open]]:flex data-[held]:flex`}
        >
          <div
            ref={pillRef}
            className="pointer-events-auto min-w-0 max-w-full shrink-0 pb-1"
          >
            <div className="grid min-w-0 max-w-full grid-cols-1 rounded-xl border border-neutral-700 bg-neutral-900 shadow-lg">
              {info && (
                <span
                  className={`min-w-0 max-w-full truncate px-2 py-1 text-xs text-neutral-400 ${
                    canReact || onReport || actions
                      ? "border-b border-neutral-700"
                      : ""
                  }`}
                >
                  {info}
                </span>
              )}
              {(canReact || onReport || actions) && (
                <div className="flex items-center justify-end gap-0.5 p-0.5">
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
                          className="size-7 shrink-0 rounded-full text-base outline-none hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-indigo-400 aria-pressed:bg-indigo-500/30"
                        >
                          {emoji}
                        </button>
                      ))}
                      <AddReaction
                        onPick={pick}
                        buttonRef={addRef}
                        className="grid size-7 shrink-0 place-items-center rounded-full text-neutral-300 outline-none hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-indigo-400"
                      />
                    </>
                  )}
                  {canReact && (actions || onReport) && (
                    <span
                      aria-hidden
                      className="mx-1 h-5 w-px shrink-0 bg-neutral-700"
                    />
                  )}
                  {actions}
                  {onReport && !actions && (
                    <button
                      type="button"
                      tabIndex={-1}
                      title={t(reported ? "report.reported" : "person.report")}
                      aria-label={t(
                        reported ? "report.reported" : "person.report",
                      )}
                      onClick={() => {
                        onReport();
                        if (
                          document.documentElement.hasAttribute("data-pointer")
                        )
                          setBarHeld(false);
                      }}
                      className="grid size-7 shrink-0 place-items-center rounded-full text-neutral-300 outline-none hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-indigo-400"
                    >
                      <TriangleAlert
                        aria-hidden="true"
                        className="size-[18px]"
                      />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      {readOnlyChips}
      {canReact && reacted.length > 0 && (
        <div className="mt-1 flex flex-wrap items-center gap-1">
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
              className={`flex h-6 items-center justify-center gap-1 rounded-full border text-xs focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-indigo-400 ${reaction.users.length > 1 ? "min-w-7 px-2" : "w-7"} ${
                isMine(reaction)
                  ? "border-indigo-400 bg-indigo-500/20 text-indigo-100"
                  : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
              }`}
            >
              {chipContent(reaction)}
            </button>
          ))}
          <AddReaction
            onPick={pick}
            className="grid h-6 w-7 place-items-center rounded-full border border-neutral-700 bg-neutral-800 text-neutral-400 hover:bg-neutral-700"
          />
        </div>
      )}
    </div>
  );
}

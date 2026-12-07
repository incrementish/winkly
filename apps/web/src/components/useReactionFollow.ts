import { useLayoutEffect, useRef, type RefObject } from "react";
import type { Reaction } from "../chat/reactions";
import {
  REACTION_FOLLOW_EVENT,
  REACTION_MEASURE_EVENT,
  type ReactionMeasure,
} from "../messageNavigation";

type ScrollPosition = { element: HTMLElement; top: number };

export function useReactionFollow(
  message: RefObject<HTMLElement | null>,
  reactions: Reaction[],
  ownIds: string[],
) {
  const pending = useRef<{
    emoji: string;
    positions: ScrollPosition[];
    log: HTMLElement;
    messageHeight: number;
  } | null>(null);

  const begin = (emoji: string) => {
    pending.current = null;
    if (
      reactions.some(
        (reaction) =>
          reaction.emoji === emoji &&
          reaction.users.some((user) => ownIds.includes(user.guestId)),
      )
    )
      return;
    const element = message.current;
    const log = element?.closest<HTMLElement>('[role="log"]');
    if (!element || !log) return;

    const positions: ScrollPosition[] = [];
    for (
      let parent = element.parentElement;
      parent && parent !== document.body;
      parent = parent.parentElement
    ) {
      if (["auto", "scroll"].includes(getComputedStyle(parent).overflowY))
        positions.push({ element: parent, top: parent.scrollTop });
    }
    if (
      !element.closest('[role="dialog"]') &&
      document.scrollingElement instanceof HTMLElement
    )
      positions.push({
        element: document.scrollingElement,
        top: document.scrollingElement.scrollTop,
      });
    if (
      positions.some(
        ({ element: scroller, top }) =>
          scroller.scrollHeight - scroller.clientHeight - top > 2,
      )
    )
      return;
    pending.current = {
      emoji,
      positions,
      log,
      messageHeight: element.getBoundingClientRect().height,
    };
  };

  useLayoutEffect(() => {
    const request = pending.current;
    if (!request) return;
    if (
      !reactions.some(
        (reaction) =>
          reaction.emoji === request.emoji &&
          reaction.users.some((user) => ownIds.includes(user.guestId)),
      )
    )
      return;
    pending.current = null;
    if (
      !message.current ||
      message.current.getBoundingClientRect().height <= request.messageHeight
    )
      return;
    const follow = () => {
      if (
        request.positions.some(
          ({ element, top }) => Math.abs(element.scrollTop - top) > 2,
        )
      )
        return;
      for (const position of request.positions) {
        position.element.scrollTop = position.element.scrollHeight;
        position.top = position.element.scrollTop;
      }
      if (
        request.positions.some(
          ({ element }) => element === document.scrollingElement,
        )
      )
        message.current?.dispatchEvent(
          new Event(REACTION_FOLLOW_EVENT, { bubbles: true }),
        );
    };
    if (request.log.hasAttribute("data-virtualized")) {
      const event = new CustomEvent<ReactionMeasure>(REACTION_MEASURE_EVENT, {
        cancelable: true,
        detail: { message: message.current, follow },
      });
      if (!request.log.dispatchEvent(event)) return;
    }
    follow();
  }, [message, reactions, ownIds]);

  return begin;
}

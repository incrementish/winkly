import { startTransition } from "react";
import { flushSync } from "react-dom";
import { setViewTransitionTiming } from "./components/layout/ViewTransition/viewTransitionTiming";

let changingChat = false;
let activeTransition: ViewTransition | undefined;

export function withoutChatTransition(update: () => void) {
  const previous = changingChat;
  changingChat = true;
  try {
    update();
  } finally {
    changingChat = previous;
  }
}

export function transitionChat(update: () => void) {
  if (changingChat) {
    update();
    return;
  }

  activeTransition?.skipTransition();
  const column = document.querySelector<HTMLElement>("[data-chat-view]");
  const style = column && getComputedStyle(column);
  if (
    !column ||
    column.hasAttribute("aria-hidden") ||
    column.hasAttribute("data-page-transitioning") ||
    style?.display === "none" ||
    style?.visibility === "hidden" ||
    !document.startViewTransition ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    startTransition(update);
    return;
  }

  column.style.viewTransitionName = "chat-navigation";
  setViewTransitionTiming();
  const transition = document.startViewTransition({
    types: ["chat-navigation"],
    update: () => {
      flushSync(() => withoutChatTransition(update));
    },
  });
  activeTransition = transition;
  const cleanup = () => {
    if (activeTransition !== transition) return;
    column.style.removeProperty("view-transition-name");
    activeTransition = undefined;
  };
  void transition.ready.catch((error: unknown) => {
    if (!(error instanceof DOMException && error.name === "AbortError"))
      console.error("Could not animate chat navigation", error);
  });
  void transition.finished.then(cleanup, (error: unknown) => {
    cleanup();
    console.error("Could not finish chat navigation", error);
  });
}

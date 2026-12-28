import { startTransition } from "react";
import { flushSync } from "react-dom";

let changingChat = false;
let activeTransition: ViewTransition | undefined;
let releaseIncoming: (() => void) | undefined;
let releaseScrollbars: (() => void) | undefined;

function visibleElement(column: Element, selector: string) {
  return Array.from(column.querySelectorAll<HTMLElement>(selector)).find(
    (element) => element.getBoundingClientRect().height > 0,
  );
}

function duration(name: string) {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  const milliseconds =
    Number.parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
  if (!Number.isFinite(milliseconds) || milliseconds < 0)
    throw new Error(`Invalid chat animation duration: ${name}`);
  return milliseconds;
}

function incomingChat(column: Element, opening: boolean) {
  const root = document.documentElement;
  const animations: Animation[] = [];
  const restore: (() => void)[] = [];
  let released = false;
  const chromeDuration = duration("--chat-chrome-transition-duration");
  const bodyDuration = duration("--chat-transition-duration");
  const incomingOffset = `${opening ? 32 : -32}px 0`;
  const animate = (
    element: Element,
    keyframes: Keyframe[],
    milliseconds: number,
  ) => {
    const animation = element.animate(keyframes, {
      duration: milliseconds,
      easing: "ease-out",
      fill: "both",
    });
    animation.pause();
    animation.currentTime = 0;
    animations.push(animation);
  };
  const body = visibleElement(column, '[role="log"]');
  if (body) {
    const top = body.getBoundingClientRect().top;
    body.classList.add("chat-transition-incoming-body");
    body.style.setProperty("--chat-live-body-top", `${top}px`);
    restore.push(() => {
      body.classList.remove("chat-transition-incoming-body");
      body.style.removeProperty("--chat-live-body-top");
    });
    animate(
      body,
      [
        { opacity: 0, translate: incomingOffset },
        { opacity: 1, translate: "0px 0" },
      ],
      bodyDuration,
    );
  }
  for (const kind of ["header", "footer"] as const) {
    const surface = visibleElement(
      column,
      kind === "header" ? ".chat-header-surface" : ".composer-surface",
    );
    const oldHeight = root.style.getPropertyValue(`--chat-old-${kind}-height`);
    const newHeight = root.style.getPropertyValue(`--chat-new-${kind}-height`);
    const headerAppearing =
      kind === "header" && oldHeight === "0px" && newHeight !== "0px";
    if (kind === "header" && oldHeight !== "0px" && newHeight === "0px")
      root.dataset.chatHeaderHiding = "";
    animate(
      root,
      [
        { [`--chat-live-${kind}-height`]: oldHeight },
        { [`--chat-live-${kind}-height`]: newHeight },
      ],
      chromeDuration,
    );
    if (!surface) continue;
    if (headerAppearing)
      animate(
        surface,
        [
          { opacity: 0, translate: incomingOffset },
          { opacity: 1, translate: "0px 0" },
        ],
        chromeDuration,
      );
    for (const child of Array.from(surface.children)) {
      if (!(child instanceof HTMLElement)) continue;
      if (getComputedStyle(child).position !== "absolute") {
        child.classList.add(`chat-transition-incoming-${kind}`);
        const bottom =
          surface.getBoundingClientRect().bottom -
          child.getBoundingClientRect().bottom;
        child.style.setProperty("--chat-content-bottom", `${bottom}px`);
        restore.push(() => {
          child.classList.remove(`chat-transition-incoming-${kind}`);
          child.style.removeProperty("--chat-content-bottom");
        });
      }
      if (!headerAppearing)
        animate(
          child,
          [
            { opacity: 0, translate: incomingOffset },
            { opacity: 1, translate: "0px 0" },
          ],
          chromeDuration,
        );
    }
  }
  root.dataset.chatTransition = "";
  return {
    finished: Promise.all(
      animations.map((animation) => animation.finished),
    ).catch((error: unknown) => {
      if (!released) console.error("Could not animate incoming chat", error);
    }),
    play: () => {
      for (const animation of animations) animation.play();
    },
    release: () => {
      if (released) return;
      released = true;
      delete root.dataset.chatTransition;
      delete root.dataset.chatHeaderHiding;
      for (const animation of animations) animation.cancel();
      for (const reset of restore) reset();
    },
  };
}

export function captureChatChrome(column: Element, phase: "old" | "new") {
  const header = column
    .querySelector(".chat-header-surface")
    ?.getBoundingClientRect();
  const footer = Array.from(column.querySelectorAll(".composer-surface"))
    .map((element) => element.getBoundingClientRect())
    .find((bounds) => bounds.height > 0);
  const style = document.documentElement.style;
  style.setProperty(
    `--chat-${phase}-header-height`,
    `${header?.height ?? 0}px`,
  );
  style.setProperty(
    `--chat-${phase}-footer-height`,
    `${footer?.height ?? 0}px`,
  );
  style.setProperty(
    `--chat-${phase}-footer-left`,
    footer
      ? `${footer.left}px`
      : phase === "new"
        ? "var(--chat-old-footer-left, 0px)"
        : `${header?.left ?? 0}px`,
  );
  style.setProperty(
    `--chat-${phase}-footer-top`,
    footer
      ? `${footer.top}px`
      : `${window.visualViewport?.height ?? window.innerHeight}px`,
  );
}

export function transitionChat(opening: boolean, update: () => void) {
  if (changingChat) {
    update();
    return;
  }

  activeTransition?.skipTransition();
  releaseIncoming?.();
  releaseIncoming = undefined;
  releaseScrollbars?.();
  releaseScrollbars = undefined;
  const column = document.querySelector<HTMLElement>("[data-chat-view]");
  const columnStyle = column && getComputedStyle(column);
  if (
    !column ||
    column.hasAttribute("data-page-transitioning") ||
    columnStyle?.display === "none" ||
    columnStyle?.visibility === "hidden" ||
    !document.startViewTransition ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    startTransition(() => {
      changingChat = true;
      try {
        update();
      } finally {
        changingChat = false;
      }
    });
    return;
  }
  const bounds = column.getBoundingClientRect();
  const scrollbarState = column.getAttribute("data-chat-switching");
  column.setAttribute("data-chat-switching", "");
  const restoreScrollbars = () => {
    if (scrollbarState === null) column.removeAttribute("data-chat-switching");
    else column.setAttribute("data-chat-switching", scrollbarState);
  };
  releaseScrollbars = restoreScrollbars;
  captureChatChrome(column, "old");
  const style = document.documentElement.style;
  style.setProperty("--chat-old-top", `${bounds.top}px`);
  style.setProperty("--chat-old-left", `${bounds.left}px`);
  style.setProperty("--chat-old-width", `${bounds.width}px`);
  column.style.viewTransitionName = "chat-body";
  column.style.setProperty(
    "view-transition-class",
    opening ? "chat-forward" : "chat-back",
  );
  for (const [selector, name] of [
    [".chat-header-surface", "private-chat-header"],
    [".composer-surface", "chat-footer"],
  ] as const) {
    const surface = visibleElement(column, selector);
    if (surface) surface.style.viewTransitionName = name;
  }
  let incoming: ReturnType<typeof incomingChat> | undefined;
  const transition = document.startViewTransition({
    types: [opening ? "chat-forward" : "chat-back"],
    update: () => {
      changingChat = true;
      try {
        flushSync(update);
      } finally {
        changingChat = false;
      }
      column.style.viewTransitionName = "none";
      for (const surface of column.querySelectorAll<HTMLElement>(
        ".chat-header-surface, .composer-surface",
      ))
        surface.style.viewTransitionName = "none";
      captureChatChrome(column, "new");
      if (activeTransition === transition) {
        incoming = incomingChat(column, opening);
        releaseIncoming = incoming.release;
      }
    },
  });
  activeTransition = transition;
  void transition.ready.then(
    () => incoming?.play(),
    (error: unknown) => {
      incoming?.release();
      if (!(error instanceof DOMException && error.name === "AbortError"))
        console.error("Could not animate chat navigation", error);
    },
  );
  void transition.finished.then(
    async () => {
      await incoming?.finished;
      incoming?.release();
      if (activeTransition === transition) {
        restoreScrollbars();
        activeTransition = undefined;
        releaseIncoming = undefined;
        releaseScrollbars = undefined;
      }
    },
    (error: unknown) => {
      incoming?.release();
      if (activeTransition === transition) {
        restoreScrollbars();
        activeTransition = undefined;
        releaseIncoming = undefined;
        releaseScrollbars = undefined;
      }
      console.error("Could not finish chat navigation", error);
    },
  );
}

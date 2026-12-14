import { addTransitionType, startTransition } from "react";

let changingChat = false;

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

  const column = document.querySelector("[data-chat-view]");
  if (column) {
    const bounds = column.getBoundingClientRect();
    captureChatChrome(column, "old");
    const style = document.documentElement.style;
    style.setProperty("--chat-old-top", `${bounds.top}px`);
    style.setProperty("--chat-old-left", `${bounds.left}px`);
    style.setProperty("--chat-old-width", `${bounds.width}px`);
  }
  startTransition(() => {
    addTransitionType(opening ? "chat-forward" : "chat-back");
    changingChat = true;
    try {
      update();
    } finally {
      changingChat = false;
    }
  });
}

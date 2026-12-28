let cancelPending: (() => void) | undefined;

export function firstFocusable(root: HTMLElement) {
  if (root.getAttribute("aria-busy") === "true") return null;
  const candidates = root.querySelectorAll<HTMLElement>(
    'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex], [contenteditable="true"]',
  );
  return (
    Array.from(candidates).find((element) => {
      if (
        (element.tabIndex < 0 &&
          !element.matches(
            'a[href], button, input:not([type="hidden"]), select, textarea, [contenteditable="true"]',
          )) ||
        element.matches('input[type="hidden"], :disabled') ||
        element.getAttribute("aria-disabled") === "true" ||
        element.closest('[inert], [hidden], [aria-hidden="true"]')
      )
        return false;
      for (
        let ancestor: HTMLElement | null = element;
        ancestor;
        ancestor = ancestor.parentElement
      ) {
        const style = getComputedStyle(ancestor);
        if (style.display === "none" || style.visibility === "hidden")
          return false;
        if (ancestor === root) break;
      }
      return true;
    }) ?? null
  );
}

export function roomsFocusTarget(page: HTMLElement) {
  if (page.getAttribute("aria-busy") === "true") return null;
  const content = page.querySelector<HTMLElement>(".rooms-overview-content");
  return (content && firstFocusable(content)) ?? firstFocusable(page);
}

export function focusSitePage(page: "terms" | "privacy" | "about") {
  const main = document.querySelector("main");
  if (!main) return;
  focusAfterNavigation(main, () => {
    const destination = Array.from(
      main.querySelectorAll<HTMLElement>(`[data-site-page="${page}"]`),
    ).find(
      (element) => !element.closest('[inert], [hidden], [aria-hidden="true"]'),
    );
    if (!destination) return null;
    const breadcrumb = destination.querySelector<HTMLElement>("nav");
    return (
      (breadcrumb && firstFocusable(breadcrumb)) ?? firstFocusable(destination)
    );
  });
}

export function focusAfterNavigation(
  root: HTMLElement,
  findTarget: () => HTMLElement | null,
) {
  cancelPending?.();
  const origin = document.activeElement;
  let frame = 0;
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(attempt);
  };
  const observer = new MutationObserver(schedule);
  const timeout = window.setTimeout(cancel, 8000);

  function cancel() {
    observer.disconnect();
    cancelAnimationFrame(frame);
    window.clearTimeout(timeout);
    document.removeEventListener("pointerdown", cancel, true);
    document.removeEventListener("keydown", cancel, true);
    if (cancelPending === cancel) cancelPending = undefined;
  }

  function attempt() {
    if (!root.isConnected) {
      cancel();
      return;
    }
    const active = document.activeElement;
    if (active !== origin && active !== document.body) {
      cancel();
      return;
    }
    const target = findTarget();
    if (!target || target.closest('[inert], [hidden], [aria-hidden="true"]'))
      return;
    target.focus({ preventScroll: true });
    if (document.activeElement === target) cancel();
  }

  cancelPending = cancel;
  document.addEventListener("pointerdown", cancel, true);
  document.addEventListener("keydown", cancel, true);
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: [
      "aria-hidden",
      "aria-disabled",
      "aria-busy",
      "inert",
      "hidden",
    ],
  });
  schedule();
}

export function conversationFocusTarget(root: HTMLElement, target: string) {
  const conversation = root.querySelector<HTMLElement>(
    "[data-conversation-target]",
  );
  if (conversation?.dataset.conversationTarget !== target) return null;
  return conversation.querySelector<HTMLElement>(
    '[data-composer] [role="textbox"]:not([aria-disabled="true"])',
  );
}

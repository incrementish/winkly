// While a popup is on the page, changes to the page's scroll lock can clamp its position. Nothing the guest did moved
// it, so this puts it back: while locked its position is held where it was, and once the popup is gone it is restored.
const ROOM_NAVIGATION = "[data-room-navigation][data-open]";
const POPUP = `[role="dialog"], [role="menu"], [role="listbox"], ${ROOM_NAVIGATION}`;
const MODAL = '[role="dialog"][aria-modal="true"]';

// Layout settles over a few frames after the scrollbar returns.
const SETTLE_FRAMES = 8;

const EPSILON = 0.5;

let drop = () => {};

// For a dialog whose button takes the guest to another page (signing out leaves the room for the lobby): where the page was
// is no use there, so it is not put back.
export const dropHeldScroll = () => drop();

export function holdScrollWhilePopups() {
  const page = document.documentElement;
  const distance = () => page.scrollHeight - page.scrollTop - page.clientHeight;
  const popupOpen = () => document.querySelector(POPUP) !== null;
  // OverlayScrollbars keeps computed overflow hidden to suppress native bars, so it cannot identify a page lock.
  const locked = () =>
    page.style.overflow === "hidden" ||
    document.querySelector(MODAL) !== null ||
    document.querySelector(ROOM_NAVIGATION) !== null;

  // Where the page was before any popup, kept from its scroll events: by the time a popup is seen, whatever opened it
  // may already have moved the page.
  let top = page.scrollTop;
  let atEnd = distance() < 1;
  // Set while a popup is open; `locked` once the page has been seen locked, which is what makes it worth restoring.
  let held: { top: number; atEnd: boolean; locked: boolean } | null = null;
  let settling = 0;

  drop = () => {
    settling++;
    held = null;
  };
  const restore = () => {
    if (!held) return;

    const target = held.atEnd
      ? page.scrollHeight - page.clientHeight
      : held.top;

    if (Math.abs(page.scrollTop - target) > EPSILON) page.scrollTop = target;
  };

  const settle = () => {
    const run = ++settling;
    let frames = 0;

    const tick = () => {
      if (run !== settling) return;

      restore();
      if (++frames < SETTLE_FRAMES) requestAnimationFrame(tick);
      else held = null;
    };

    tick();
  };

  // The guest taking over, once the popup is gone, ends the restoring; input to the popup itself does not.
  const stopSettling = () => {
    if (popupOpen()) return;

    settling++;
    held = null;
  };
  for (const type of ["wheel", "touchstart", "keydown", "pointerdown"]) {
    window.addEventListener(type, stopSettling, { passive: true });
  }

  window.addEventListener(
    "scroll",
    () => {
      if (popupOpen()) {
        if (held?.locked && locked()) restore();
        return;
      }

      top = page.scrollTop;
      atEnd = distance() < 1;
    },
    { passive: true },
  );

  let wasOpen = popupOpen();

  // A page that was too short to scroll and then fills up (the lobby once its rooms are in) was never scrolled, so no
  // scroll event says it is no longer at its end.
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => {
      if (popupOpen()) return;

      top = page.scrollTop;
      atEnd = distance() < 1;
    }).observe(document.body);
  }

  const update = () => {
    const open = popupOpen();

    if (open && !wasOpen) {
      settling++;
      held = { top, atEnd, locked: false };
    }

    if (open && held && locked()) {
      held.locked = true;
      restore();
    }

    if (!open && wasOpen && held) {
      if (held.locked) settle();
      else held = null;
    }

    wasOpen = open;
  };

  const observer = new MutationObserver(update);
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-open"],
  });
  observer.observe(page, { attributes: true, attributeFilter: ["style"] });
}

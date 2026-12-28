import { afterEach, expect, it, vi } from "vitest";
import { transitionChat } from "./chatTransition";

afterEach(() => {
  document.querySelector("[data-chat-view]")?.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each(["hidden", "page transition"])(
  "does not start a second transition during a %s",
  (condition) => {
    const column = document.createElement("div");
    column.dataset.chatView = "";
    if (condition === "hidden") column.setAttribute("aria-hidden", "true");
    else column.dataset.pageTransitioning = "";
    document.body.append(column);
    const start = vi.fn();
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: start,
    });

    const update = vi.fn();
    transitionChat(update);

    expect(update).toHaveBeenCalledOnce();
    expect(start).not.toHaveBeenCalled();
    Reflect.deleteProperty(document, "startViewTransition");
  },
);

it("crossfades a chat change in one view transition", async () => {
  const column = document.createElement("div");
  column.dataset.chatView = "";
  document.body.append(column);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const start = vi.fn((options: { update: () => void }) => {
    expect(column.style.viewTransitionName).toBe("chat-navigation");
    options.update();
    return {
      ready: Promise.resolve(),
      finished: Promise.resolve(),
      skipTransition: vi.fn(),
    };
  });
  Object.defineProperty(document, "startViewTransition", {
    configurable: true,
    value: start,
  });
  try {
    const update = vi.fn();
    transitionChat(() => transitionChat(update));
    expect(update).toHaveBeenCalledOnce();
    expect(start).toHaveBeenCalledOnce();
    await Promise.resolve();
    expect(column.style.viewTransitionName).toBe("");
  } finally {
    Reflect.deleteProperty(document, "startViewTransition");
  }
});

import { afterEach, expect, it, vi } from "vitest";
import { captureChatChrome, transitionChat } from "./chatTransition";

afterEach(() => {
  const style = document.documentElement.style;
  for (const name of Array.from(style))
    if (name.startsWith("--chat-")) style.removeProperty(name);
});

it("keeps the previous chrome heights while measuring the incoming chat, ignoring hidden footers", () => {
  const column = document.createElement("div");
  const header = document.createElement("div");
  header.className = "chat-header-surface";
  const hiddenFooter = document.createElement("div");
  hiddenFooter.className = "composer-surface";
  const footer = document.createElement("div");
  footer.className = "composer-surface";
  column.append(header, hiddenFooter, footer);
  const headerBounds = vi.spyOn(header, "getBoundingClientRect");
  const footerBounds = vi.spyOn(footer, "getBoundingClientRect");
  headerBounds.mockReturnValue(DOMRect.fromRect({ height: 64 }));
  footerBounds.mockReturnValue(
    DOMRect.fromRect({ x: 320, y: 800, height: 96 }),
  );
  captureChatChrome(column, "old");
  headerBounds.mockReturnValue(DOMRect.fromRect({ height: 96 }));
  footerBounds.mockReturnValue(
    DOMRect.fromRect({ x: 320, y: 832, height: 64 }),
  );
  captureChatChrome(column, "new");

  const style = document.documentElement.style;
  expect(style.getPropertyValue("--chat-old-header-height")).toBe("64px");
  expect(style.getPropertyValue("--chat-new-header-height")).toBe("96px");
  expect(style.getPropertyValue("--chat-old-footer-height")).toBe("96px");
  expect(style.getPropertyValue("--chat-new-footer-height")).toBe("64px");
  expect(style.getPropertyValue("--chat-old-footer-top")).toBe("800px");
  expect(style.getPropertyValue("--chat-new-footer-top")).toBe("832px");
  expect(style.getPropertyValue("--chat-new-footer-left")).toBe("320px");
});

it("collapses missing chrome to zero", () => {
  captureChatChrome(document.createElement("div"), "new");
  const style = document.documentElement.style;
  expect(style.getPropertyValue("--chat-new-header-height")).toBe("0px");
  expect(style.getPropertyValue("--chat-new-footer-height")).toBe("0px");
});

it.each(["hidden", "page transition"])(
  "updates without taking a chat snapshot during a %s",
  (condition) => {
    const column = document.createElement("div");
    column.dataset.chatView = "";
    if (condition === "hidden") column.style.visibility = "hidden";
    else column.dataset.pageTransitioning = "";
    document.body.append(column);
    const original = Object.getOwnPropertyDescriptor(
      document,
      "startViewTransition",
    );
    const start = vi.fn();
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: start,
    });
    try {
      const update = vi.fn();
      transitionChat(true, update);
      expect(update).toHaveBeenCalledOnce();
      expect(start).not.toHaveBeenCalled();
    } finally {
      column.remove();
      if (original)
        Object.defineProperty(document, "startViewTransition", original);
      else Reflect.deleteProperty(document, "startViewTransition");
    }
  },
);

it.each([
  [0, 64],
  [64, 0],
  [64, 64],
])(
  "captures only the outgoing view and leaves the incoming controls live before the animation finishes (header: %i to %i)",
  async (oldHeaderHeight, newHeaderHeight) => {
    const column = document.createElement("div");
    column.dataset.chatView = "";
    const header = document.createElement("div");
    header.className = "chat-header-surface";
    header.innerHTML = "<button>Old profile</button>";
    const footer = document.createElement("div");
    footer.className = "composer-surface";
    footer.innerHTML = "<input disabled>";
    column.append(header, footer);
    document.body.append(column);
    const headerBounds = vi
      .spyOn(header, "getBoundingClientRect")
      .mockReturnValue(DOMRect.fromRect({ height: oldHeaderHeight }));
    vi.spyOn(footer, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ y: 800, height: 110 }),
    );
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty("--chat-transition-duration", "250ms");
    rootStyle.setProperty("--chat-chrome-transition-duration", "500ms");
    const original = Object.getOwnPropertyDescriptor(
      document,
      "startViewTransition",
    );
    const originalAnimate = Object.getOwnPropertyDescriptor(
      Element.prototype,
      "animate",
    );
    const animations: Animation[] = [];
    Object.defineProperty(Element.prototype, "animate", {
      configurable: true,
      value: function (
        this: Element,
        keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
        options?: number | KeyframeAnimationOptions,
      ) {
        const animation = new Animation(
          new KeyframeEffect(this, keyframes, options),
        );
        animations.push(animation);
        return animation;
      },
    });
    const media = vi.fn<typeof window.matchMedia>().mockReturnValue({
      matches: false,
      media: "(prefers-reduced-motion: reduce)",
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
    });
    vi.stubGlobal("matchMedia", media);
    let commit: (() => void) | undefined;
    let ready: (() => void) | undefined;
    let finish: (() => void) | undefined;
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: (options: StartViewTransitionOptions) => {
        commit = options.update ?? undefined;
        let skip: (() => void) | undefined;
        return {
          ready: new Promise<void>((resolve) => (ready = resolve)),
          finished: new Promise<void>((resolve) => {
            finish = resolve;
            skip = resolve;
          }),
          skipTransition: () => skip?.(),
        };
      },
    });
    try {
      const newProfile = document.createElement("button");
      newProfile.textContent = "New profile";
      const clicked = vi.fn();
      newProfile.addEventListener("click", clicked);
      const input = document.createElement("input");
      transitionChat(true, () => {
        header.replaceChildren(newProfile);
        headerBounds.mockReturnValue(
          DOMRect.fromRect({ height: newHeaderHeight }),
        );
        footer.replaceChildren(input);
      });
      expect(column.style.viewTransitionName).toBe("chat-body");
      expect(column).toHaveAttribute("data-chat-switching");
      expect(header.style.viewTransitionName).toBe(
        oldHeaderHeight ? "private-chat-header" : "",
      );
      commit?.();
      expect(column.style.viewTransitionName).toBe("none");
      expect(header.style.viewTransitionName).toBe("none");
      expect(footer.style.viewTransitionName).toBe("none");
      expect(document.documentElement).toHaveAttribute("data-chat-transition");
      const headerAnimations = animations.filter(
        (animation) =>
          animation.effect instanceof KeyframeEffect &&
          animation.effect.target === header,
      );
      expect(headerAnimations).toHaveLength(
        oldHeaderHeight === 0 && newHeaderHeight > 0 ? 1 : 0,
      );
      const incomingChrome = animations.find(
        (animation) =>
          animation.effect instanceof KeyframeEffect &&
          animation.effect.target ===
            (newHeaderHeight === 0
              ? input
              : oldHeaderHeight === 0
                ? header
                : newProfile),
      );
      if (!(incomingChrome?.effect instanceof KeyframeEffect))
        throw new Error("Missing incoming chrome animation");
      expect(incomingChrome.effect.getKeyframes()[0].translate).toBe("32px 0");
      expect(
        document.documentElement.hasAttribute("data-chat-header-hiding"),
      ).toBe(oldHeaderHeight > 0 && newHeaderHeight === 0);
      ready?.();
      await Promise.resolve();
      newProfile.click();
      input.focus();
      input.value = "Ready before the animation finishes";
      expect(clicked).toHaveBeenCalledOnce();
      expect(document.activeElement).toBe(input);
      expect(input).not.toBeDisabled();
      expect(document.documentElement).toHaveAttribute("data-chat-transition");
      transitionChat(false, () => {
        newProfile.textContent = "Next profile";
        headerBounds.mockReturnValue(DOMRect.fromRect({ height: 64 }));
      });
      commit?.();
      ready?.();
      await Promise.resolve();
      const returningChrome = [...animations]
        .reverse()
        .find(
          (animation) =>
            animation.effect instanceof KeyframeEffect &&
            animation.effect.target ===
              (newHeaderHeight === 0 ? header : newProfile),
        );
      if (!(returningChrome?.effect instanceof KeyframeEffect))
        throw new Error("Missing returning chrome animation");
      expect(returningChrome.effect.getKeyframes()[0].translate).toBe(
        "-32px 0",
      );
      expect(document.documentElement).toHaveAttribute("data-chat-transition");
      expect(document.documentElement).not.toHaveAttribute(
        "data-chat-header-hiding",
      );
      expect(newProfile).toHaveTextContent("Next profile");
      finish?.();
      await Promise.resolve();
      expect(document.documentElement).toHaveAttribute("data-chat-transition");
      for (const animation of animations) animation.finish();
      await vi.waitFor(() =>
        expect(document.documentElement).not.toHaveAttribute(
          "data-chat-transition",
        ),
      );
      expect(column).not.toHaveAttribute("data-chat-switching");
    } finally {
      finish?.();
      for (const animation of animations) animation.finish();
      await Promise.resolve();
      column.remove();
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
      if (original)
        Object.defineProperty(document, "startViewTransition", original);
      else Reflect.deleteProperty(document, "startViewTransition");
      if (originalAnimate)
        Object.defineProperty(Element.prototype, "animate", originalAnimate);
      else Reflect.deleteProperty(Element.prototype, "animate");
    }
  },
);

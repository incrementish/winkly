import {
  forwardRef,
  useCallback,
  useLayoutEffect,
  useRef,
  type HTMLAttributes,
  type RefObject,
} from "react";
import { OverlayScrollbars } from "overlayscrollbars";
import "./ScrollArea.css";

export const ScrollArea = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement> & {
    viewportRef?: RefObject<HTMLElement | null>;
    onViewportChange?: (viewport: HTMLElement | null) => void;
    enabled?: boolean;
    /** A descendant that does the scrolling, while the bar runs along the whole of this element. */
    scrollSelector?: string;
  }
>(function ScrollArea(
  {
    viewportRef,
    onViewportChange,
    enabled = true,
    scrollSelector,
    children,
    ...props
  },
  forwardedRef,
) {
  const ref = useRef<HTMLDivElement>(null);
  const setRef = useCallback(
    (element: HTMLDivElement | null) => {
      ref.current = element;
      if (typeof forwardedRef === "function") forwardedRef(element);
      else if (forwardedRef) forwardedRef.current = element;
    },
    [forwardedRef],
  );

  useLayoutEffect(() => {
    if (!enabled || !ref.current) return;
    const target = ref.current;
    const inner = scrollSelector
      ? target.querySelector<HTMLElement>(scrollSelector)
      : null;
    const scrollbars = OverlayScrollbars(
      inner
        ? {
            target: inner,
            elements: { viewport: inner, content: false, padding: false },
            scrollbars: { slot: target },
          }
        : target,
      {
        overflow: { x: "hidden", y: "scroll" },
        scrollbars: {
          theme: "os-theme-winkly",
          autoHide: "never",
          clickScroll: "instant",
          pointers: ["mouse", "pen"],
        },
      },
    );
    const viewport = scrollbars.elements().viewport;
    if (viewportRef) viewportRef.current = viewport;
    onViewportChange?.(viewport);
    return () => {
      if (viewportRef) viewportRef.current = null;
      onViewportChange?.(null);
      scrollbars.destroy();
    };
  }, [enabled, scrollSelector, viewportRef, onViewportChange]);

  return (
    <div ref={setRef} {...props}>
      {scrollSelector ? (
        children
      ) : (
        <div className="scroll-content">{children}</div>
      )}
    </div>
  );
});

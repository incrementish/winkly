import {
  forwardRef,
  useCallback,
  useLayoutEffect,
  useRef,
  type HTMLAttributes,
  type RefObject,
} from "react";
import { OverlayScrollbars } from "overlayscrollbars";

export const ScrollArea = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement> & {
    viewportRef?: RefObject<HTMLElement | null>;
    onViewportChange?: (viewport: HTMLElement | null) => void;
    enabled?: boolean;
  }
>(function ScrollArea(
  { viewportRef, onViewportChange, enabled = true, children, ...props },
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
    const scrollbars = OverlayScrollbars(ref.current, {
      overflow: { x: "hidden", y: "scroll" },
      scrollbars: {
        theme: "os-theme-winkly",
        autoHide: "never",
        clickScroll: "instant",
        pointers: ["mouse", "pen"],
      },
    });
    const viewport = scrollbars.elements().viewport;
    if (viewportRef) viewportRef.current = viewport;
    onViewportChange?.(viewport);
    return () => {
      if (viewportRef) viewportRef.current = null;
      onViewportChange?.(null);
      scrollbars.destroy();
    };
  }, [enabled, viewportRef, onViewportChange]);

  return (
    <div ref={setRef} {...props}>
      <div className="scroll-content">{children}</div>
    </div>
  );
});

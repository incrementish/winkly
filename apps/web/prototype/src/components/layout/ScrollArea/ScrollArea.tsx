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
    enabled?: boolean;
  }
>(function ScrollArea(
  { viewportRef, enabled = true, children, ...props },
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
    if (viewportRef) viewportRef.current = scrollbars.elements().viewport;
    return () => {
      if (viewportRef) viewportRef.current = null;
      scrollbars.destroy();
    };
  }, [enabled, viewportRef]);

  return (
    <div ref={setRef} {...props}>
      <div className="scroll-content">{children}</div>
    </div>
  );
});

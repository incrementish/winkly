import { useEffect, useRef, type ReactNode } from "react";
import { ScrollArea } from "../ScrollArea/ScrollArea";

export function DialogScrollArea({ children }: { children: ReactNode }) {
  const scrollbarPointer = useRef<number | null>(null);

  useEffect(() => {
    function handlePointerEnd(event: PointerEvent) {
      if (event.pointerId !== scrollbarPointer.current) return;
      // Keep scrollbar interactions from counting as outside clicks.
      if (event.type === "pointerup") event.preventDefault();
      scrollbarPointer.current = null;
    }

    window.addEventListener("pointerup", handlePointerEnd, true);
    window.addEventListener("pointercancel", handlePointerEnd, true);
    return () => {
      window.removeEventListener("pointerup", handlePointerEnd, true);
      window.removeEventListener("pointercancel", handlePointerEnd, true);
    };
  }, []);

  return (
    <ScrollArea
      className="profile-dialog-scroll absolute! inset-0 [&_[data-overlayscrollbars-viewport]]:overscroll-contain [&_.scroll-content]:grid [&_.scroll-content]:min-h-full [&_.scroll-content]:place-items-center [&_.scroll-content]:p-4"
      onPointerDownCapture={(event) => {
        if (
          event.target instanceof Element &&
          event.target.closest(".os-scrollbar")
        ) {
          scrollbarPointer.current = event.pointerId;
        }
      }}
    >
      {children}
    </ScrollArea>
  );
}

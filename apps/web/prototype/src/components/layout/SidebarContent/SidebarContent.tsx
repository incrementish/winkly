import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ScrollArea } from "../ScrollArea/ScrollArea";

export function SidebarContent({
  controls,
  children,
}: {
  controls?: ReactNode;
  children: ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const controlsElement = controlsRef.current;
    if (!container || !controlsElement) return;

    const update = () => {
      setCompact(container.clientHeight - controlsElement.offsetHeight < 200);
    };
    const observer = new ResizeObserver(update);
    observer.observe(container);
    observer.observe(controlsElement);
    update();
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="sidebar-content min-h-0 flex-1">
      <ScrollArea
        className={`sidebar-scroll h-full ${compact ? "compact [&_[data-overlayscrollbars-viewport]]:scroll-p-1 [&:has(.os-scrollbar-vertical:not(.os-scrollbar-unusable))_.chat-list_.scroll-content]:pr-3" : "[&>.scroll-content]:flex [&>.scroll-content]:h-full [&>.scroll-content]:min-h-0 [&>.scroll-content]:flex-col"}`}
        enabled={compact}
      >
        {controls && (
          <div ref={controlsRef} className="sidebar-controls pt-4">
            {controls}
          </div>
        )}
        <ScrollArea
          className={`chat-list min-h-0 flex-1 px-2 ${controls ? "pt-1" : "pt-3"} pb-3 ${compact ? "overflow-visible" : "overflow-y-auto"} [&:has(.os-scrollbar-vertical:not(.os-scrollbar-unusable))_.scroll-content]:pr-3`}
          enabled={!compact}
        >
          {children}
        </ScrollArea>
      </ScrollArea>
    </div>
  );
}

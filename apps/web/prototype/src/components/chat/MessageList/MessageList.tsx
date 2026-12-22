import type { HTMLAttributes, ReactNode, RefObject } from "react";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";

export function MessageList({
  name,
  viewportRef,
  children,
  ...events
}: Pick<
  HTMLAttributes<HTMLDivElement>,
  "onFocus" | "onBlur" | "onKeyDownCapture"
> & {
  name: string;
  viewportRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  return (
    <ScrollArea
      {...events}
      className="messages min-h-0 flex-1 overflow-y-auto px-6 py-message-list-inset"
      viewportRef={viewportRef}
      role="log"
      aria-label={`Messages in ${name}`}
      aria-live="polite"
    >
      {children}
    </ScrollArea>
  );
}

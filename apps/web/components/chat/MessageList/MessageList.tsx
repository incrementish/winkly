import type { HTMLAttributes, ReactNode, RefObject } from "react";
import { useTranslation } from "react-i18next";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";

export function MessageSearchResults({ count }: { count: number }) {
  const { t } = useTranslation("prototype");
  return (
    <p className="search-results pt-3 pb-section-inset text-center text-label text-text-muted">
      {t("searchResults", { count })}
    </p>
  );
}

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
  const { t } = useTranslation("prototype");
  return (
    <ScrollArea
      {...events}
      className="messages min-h-0 flex-1 overflow-y-auto px-6 py-message-list-inset chat-mobile:p-3.5 [&_.scroll-content]:flex [&_.scroll-content]:min-h-full [&_.scroll-content]:flex-col [&_.scroll-content>*]:shrink-0"
      viewportRef={viewportRef}
      role="log"
      aria-label={t("messagesIn", { name })}
      aria-live="polite"
    >
      {children}
    </ScrollArea>
  );
}

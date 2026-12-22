import type { ReactNode } from "react";

type MessageBubbleProps = {
  children: ReactNode;
  own?: boolean;
  navigationId?: string;
  tabIndex?: number;
  describedBy?: string;
  label?: string;
  onOpen?: () => void;
};

export function MessageBubble({
  children,
  own = false,
  navigationId,
  tabIndex,
  describedBy,
  label,
  onOpen,
}: MessageBubbleProps) {
  if (onOpen) {
    return (
      <button
        type="button"
        className={`bubble room-message block scroll-mt-[72px] rounded-[18px] border-0 bg-surface-hover px-3 py-2 text-left text-sm leading-5 whitespace-pre-wrap text-text-message [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus-ring focus-visible:outline-offset-2 ${own ? "bg-message-own" : ""}`}
        data-nav-id={navigationId}
        tabIndex={tabIndex}
        aria-label={label}
        aria-describedby={describedBy}
        onClick={onOpen}
      >
        {children}
      </button>
    );
  }

  return (
    <div
      className={`bubble scroll-mt-[72px] rounded-[18px] bg-surface-hover px-3 py-2 text-sm leading-5 whitespace-pre-wrap text-text-message [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus-ring focus-visible:outline-offset-2 ${own ? "bg-message-own" : ""}`}
      data-nav-id={navigationId}
      tabIndex={tabIndex}
      aria-describedby={describedBy}
      onClick={(event) => event.currentTarget.focus()}
    >
      {children}
    </div>
  );
}

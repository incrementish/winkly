import type { ReactNode } from "react";

export const MESSAGE_BUBBLE_TEXT_CLASS =
  "rounded-message px-3 py-2 text-sm leading-5 whitespace-pre-wrap wrap-anywhere";
export const MESSAGE_BUBBLE_RECEIVED_CLASS =
  "bg-surface-hover text-text-message";
export const MESSAGE_BUBBLE_OWN_CLASS = "bg-message-own text-text-message";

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
        className={`bubble room-message block scroll-mt-conversation-header border-0 text-left hover:brightness-115 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus-ring focus-visible:outline-offset-2 ${MESSAGE_BUBBLE_TEXT_CLASS} ${own ? MESSAGE_BUBBLE_OWN_CLASS : MESSAGE_BUBBLE_RECEIVED_CLASS}`}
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
      className={`bubble scroll-mt-conversation-header focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus-ring focus-visible:outline-offset-2 ${MESSAGE_BUBBLE_TEXT_CLASS} ${own ? MESSAGE_BUBBLE_OWN_CLASS : MESSAGE_BUBBLE_RECEIVED_CLASS}`}
      data-nav-id={navigationId}
      tabIndex={tabIndex}
      aria-describedby={describedBy}
      onClick={(event) => {
        if (!(event.target as HTMLElement).closest("button, a, iframe"))
          event.currentTarget.focus();
      }}
    >
      {children}
    </div>
  );
}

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
  const classes = `bubble scroll-mt-[72px] rounded-[18px] bg-[#505154] px-3 py-2 text-sm leading-5 text-[#f6f6f7] whitespace-pre-wrap [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[#9a8bff] focus-visible:outline-offset-2 ${
    own ? "bg-[linear-gradient(120deg,#985af2,#c23be9)]" : ""
  }`;

  if (onOpen) {
    return (
      <button
        type="button"
        className={`${classes} room-message block border-0 text-left`}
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
      className={classes}
      data-nav-id={navigationId}
      tabIndex={tabIndex}
      aria-describedby={describedBy}
      onClick={(event) => event.currentTarget.focus()}
    >
      {children}
    </div>
  );
}

import type { ReactNode } from "react";

export function MessageActionsFrame({
  time,
  timeId,
  compact = false,
  positioned = true,
  label,
  children,
}: {
  time: ReactNode;
  timeId?: string;
  compact?: boolean;
  positioned?: boolean;
  label?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={`message-actions flex w-max max-w-full rounded-xl border border-solid border-border-default bg-surface-base shadow-message-actions ${positioned ? "invisible absolute right-0 bottom-message-actions-offset z-3 after:absolute after:inset-x-0 after:top-full after:h-1.5" : ""} ${compact ? "flex-row items-center py-inset-minimal pr-1 pl-inline-compact" : "flex-col p-inset-minimal"}`}
    >
      <span
        className="message-action-time whitespace-nowrap px-inline-compact py-1 text-center text-micro text-text-secondary"
        id={timeId}
      >
        {time}
      </span>
      {children && (
        <div
          className="message-action-controls flex items-center gap-0.5"
          data-bar
          role="group"
          aria-label={label}
        >
          {children}
        </div>
      )}
    </div>
  );
}

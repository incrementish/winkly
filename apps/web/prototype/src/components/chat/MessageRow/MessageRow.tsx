import type { KeyboardEventHandler, ReactNode, SyntheticEvent } from "react";

export function MessageRow({
  messageId,
  timestamp,
  own,
  continuation,
  hasNext,
  notificationTarget,
  avatar,
  sender,
  children,
  reactions,
  onKeyDown,
  onInteraction,
}: {
  messageId?: string;
  timestamp?: string;
  own?: boolean;
  continuation?: boolean;
  hasNext?: boolean;
  notificationTarget?: boolean;
  avatar?: ReactNode;
  sender?: ReactNode;
  children: ReactNode;
  reactions?: ReactNode;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
  onInteraction?: (event: SyntheticEvent<HTMLDivElement>) => void;
}) {
  return (
    <div
      className={`message-group ${continuation ? "continuation" : ""} ${hasNext ? "has-next" : ""}`}
      data-message
      data-message-id={messageId}
      data-notification-target={notificationTarget || undefined}
      onKeyDown={onKeyDown}
    >
      {timestamp && (
        <div className="timestamp py-[17px] text-center text-[11px] font-semibold text-text-timestamp">
          {timestamp}
        </div>
      )}
      <div
        className={`message-line my-[3px] flex items-end gap-1.5 ${own ? "own" : ""}`}
      >
        {!own &&
          (hasNext ? (
            <span className="message-avatar invisible" aria-hidden="true" />
          ) : (
            avatar
          ))}
        <div className="message-content min-w-0 max-w-[min(65%,540px)]">
          {sender && (
            <span className="sender-name mb-[5px] ml-[5px] flex items-center gap-[5px] text-[11px] text-text-sender">
              {sender}
            </span>
          )}
          <div
            className="message-interaction relative"
            onPointerEnter={onInteraction}
            onFocus={onInteraction}
          >
            {children}
          </div>
          {reactions}
        </div>
      </div>
    </div>
  );
}

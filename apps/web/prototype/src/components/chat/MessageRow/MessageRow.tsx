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
      className={`message-group ${continuation ? (own ? "[&_.bubble]:rounded-tr-md" : "[&_.bubble]:rounded-tl-md") : ""} ${hasNext ? (own ? "[&_.bubble]:rounded-br-md" : "[&_.bubble]:rounded-bl-md") : ""} ${notificationTarget ? "[&_.bubble]:outline-2! [&_.bubble]:outline-solid! [&_.bubble]:outline-accent! [&_.bubble]:outline-offset-3!" : ""}`}
      data-message
      data-message-id={messageId}
      data-notification-target={notificationTarget || undefined}
      onKeyDown={onKeyDown}
    >
      {timestamp && (
        <div className="timestamp py-timestamp-inset text-center text-micro font-semibold text-text-timestamp">
          {timestamp}
        </div>
      )}
      <div
        className={`message-line my-inset-minimal flex items-end gap-1.5 [&:has(.message-reactions)>.person-avatar-button]:mb-4 ${continuation ? "mt-0.5" : ""} ${own ? "own justify-end" : ""}`}
      >
        {!own &&
          (hasNext ? (
            <span className="message-avatar invisible" aria-hidden="true" />
          ) : (
            avatar
          ))}
        <div className="message-content min-w-0 max-w-message-content-max">
          {sender && (
            <span className="sender-name mb-inline-tight ml-inline-tight flex items-center gap-inline-tight text-micro text-text-sender">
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

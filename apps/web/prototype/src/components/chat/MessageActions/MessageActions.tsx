import { Flag, Reply } from "lucide-react";
import { ReactionPicker } from "../ReactionPicker/ReactionPicker";

export function MessageActions({
  time,
  timeId,
  own,
  readOnly,
  reactions,
  onToggleReaction,
  onReply,
  onReport,
}: {
  time: string;
  timeId: string;
  own: boolean;
  readOnly: boolean;
  reactions: string[];
  onToggleReaction: (emoji: string) => void;
  onReply?: () => void;
  onReport: () => void;
}) {
  return (
    <div
      className={`message-actions absolute right-0 bottom-message-actions-offset z-3 flex w-max flex-col rounded-xl border border-solid border-border-default bg-surface-base p-inset-minimal shadow-message-actions invisible ${readOnly && !own ? "read-only-actions" : ""}`}
    >
      <span
        className="message-action-time whitespace-nowrap px-inline-compact py-1 text-center text-micro text-text-secondary"
        id={timeId}
      >
        {time}
      </span>
      {!own && (
        <div
          className="message-action-controls flex items-center gap-0.5"
          data-bar
          role="group"
          aria-label={
            readOnly ? "Message actions" : "Message reactions and actions"
          }
        >
          {!readOnly && (
            <>
              {["👍", "❤️", "😆", "😮"].map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  tabIndex={-1}
                  aria-label={`React with ${emoji}`}
                  aria-pressed={reactions.includes(emoji)}
                  onClick={() => onToggleReaction(emoji)}
                >
                  {emoji}
                </button>
              ))}
              <ReactionPicker
                selected={reactions}
                onToggle={onToggleReaction}
              />
              {onReply && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Reply to message"
                  title="Reply to message"
                  onClick={onReply}
                >
                  <Reply size={18} aria-hidden="true" />
                </button>
              )}
            </>
          )}
          <button
            type="button"
            tabIndex={-1}
            aria-label="Report message"
            title="Report message"
            onClick={onReport}
          >
            <Flag size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

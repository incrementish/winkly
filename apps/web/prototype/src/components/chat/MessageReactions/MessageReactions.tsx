type ReceivedReaction = { author: string; emoji: string };

export function MessageReactions({
  received = [],
  own = [],
  readOnly = false,
  onRemove,
}: {
  received?: ReceivedReaction[];
  own?: string[];
  readOnly?: boolean;
  onRemove: (emoji: string) => void;
}) {
  if (received.length === 0 && own.length === 0) return null;
  return (
    <div
      className="message-reactions relative -mt-2 flex flex-wrap justify-end gap-0.5 pr-2"
      role="group"
      aria-label={received.length ? "Reactions" : "Your reactions"}
    >
      {received.map((reaction) => (
        <span
          key={`${reaction.author}:${reaction.emoji}`}
          className="grid size-6 place-items-center rounded-full border-0 bg-surface-base p-0 text-reaction! leading-none!"
          role="img"
          aria-label={`${reaction.author} reacted ${reaction.emoji}`}
          title={`${reaction.author} reacted ${reaction.emoji}`}
        >
          {reaction.emoji}
        </span>
      ))}
      {own.map((emoji) => (
        <button
          key={emoji}
          type="button"
          className="grid size-6 place-items-center rounded-full border-0 bg-surface-base p-0 text-reaction! leading-none! disabled:cursor-default"
          data-chip
          tabIndex={-1}
          disabled={readOnly}
          aria-label={
            readOnly ? `${emoji} reaction` : `Remove ${emoji} reaction`
          }
          onClick={() => onRemove(emoji)}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}

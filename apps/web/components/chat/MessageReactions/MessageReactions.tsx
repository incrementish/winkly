import { useTranslation } from "react-i18next";

type ReceivedReaction = { id?: string; author: string; emoji: string };

export function MessageReactions({
  received = [],
  own = [],
  readOnly = false,
  onRemove,
  tabIndex = -1,
}: {
  received?: ReceivedReaction[];
  own?: string[];
  readOnly?: boolean;
  onRemove: (emoji: string) => void;
  tabIndex?: number;
}) {
  const { t } = useTranslation("prototype");
  if (received.length === 0 && own.length === 0) return null;
  return (
    <div
      className="message-reactions relative -mt-2 flex flex-wrap justify-end gap-0.5 pr-2"
      role="group"
      aria-label={t(received.length ? "reactions" : "yourReactions")}
    >
      {received.map((reaction) => (
        <span
          key={`${reaction.id ?? reaction.author}:${reaction.emoji}`}
          className="grid size-6 place-items-center rounded-full border-0 bg-surface-base p-0 text-reaction! leading-none!"
          role="img"
          aria-label={t("personReacted", {
            name: reaction.author,
            emoji: reaction.emoji,
          })}
          title={t("personReacted", {
            name: reaction.author,
            emoji: reaction.emoji,
          })}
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
          tabIndex={tabIndex}
          disabled={readOnly}
          aria-label={t(readOnly ? "reaction" : "removeReaction", { emoji })}
          onClick={() => onRemove(emoji)}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}

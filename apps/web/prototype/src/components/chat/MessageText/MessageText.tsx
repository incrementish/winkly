import { splitMentions } from "../../../../../legacy/chat/mentions";

export function MessageText({
  text,
  people,
  labelForPerson,
}: {
  text: string;
  people: readonly { guestId: string; nickname: string }[];
  labelForPerson: (id: string) => string;
}) {
  return splitMentions(text, people).map((piece, index) => {
    if (typeof piece === "string") return piece;
    const label = labelForPerson(piece.mention.guestId);
    return (
      <span
        key={index}
        className="message-mention rounded-sm bg-surface-message-mention font-semibold text-text-history"
        data-mention-id={piece.mention.guestId}
        title={label}
      >
        @{label}
      </span>
    );
  });
}

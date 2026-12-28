import { createContext, useContext, type ReactNode } from "react";
import { PLAIN_AVATAR } from "../../../chat/avatar";
import { splitMentions } from "../../../chat/mentions";
import type { Member } from "../../../chat/types";
import { IdentityProfile, useIdentityNames } from "../Identity/Identity";

export interface MentionsValue {
  people: Member[];
  selfGuestId: string;
}

const MentionsContext = createContext<MentionsValue | null>(null);
export const MentionsProvider = MentionsContext.Provider;

export function MentionedText({
  text,
  onDark = false,
  people,
}: {
  text: string;
  onDark?: boolean;
  people?: Member[];
}): ReactNode {
  const value = useContext(MentionsContext);
  const names = useIdentityNames();
  if (!value || !text.includes("@")) return text;
  return splitMentions(text, people ?? value.people).map((piece, index) =>
    typeof piece === "string" ? (
      piece
    ) : (
      <span key={index} data-mention>
        <IdentityProfile
          person={{
            ...piece.mention,
            avatar: piece.mention.avatar ?? PLAIN_AVATAR,
            role: piece.mention.role ?? "guest",
          }}
          nameButton
          tabIndex={-1}
          className={`${onDark ? "text-indigo-300" : "text-indigo-400"} cursor-pointer hover:underline`}
        >
          {piece.text.includes("#")
            ? names.label(piece.mention)
            : piece.text.slice(1)}
        </IdentityProfile>
      </span>
    ),
  );
}

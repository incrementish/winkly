import { useState } from "react";
import type { JSONContent } from "@tiptap/core";
import {
  MEMBER_INTRODUCTION_LIMIT,
  MEMBER_MESSAGE_LIMIT,
} from "../../../../shared/memberProtocol.mjs";
import {
  memberDraftId,
  sendMemberDraft,
  updateMemberDraft,
  type MemberComposerProps,
  type MemberComposerSurface,
  type MemberDraft,
} from "../memberDrafts";

export function useMemberDraft(
  props: MemberComposerProps,
  surface: MemberComposerSurface,
) {
  const { target, introduction = false, sentIntroduction, drafts } = props;
  const id = memberDraftId(target, introduction, surface);
  const [initial] = useState<MemberDraft>(() =>
    sentIntroduction
      ? { text: sentIntroduction.text, key: crypto.randomUUID() }
      : (drafts.get(id) ?? { text: "", key: crypto.randomUUID() }),
  );
  const [draft, setDraft] = useState(initial);

  return {
    initial,
    text: sentIntroduction?.text ?? draft.text,
    maximum: introduction ? MEMBER_INTRODUCTION_LIMIT : MEMBER_MESSAGE_LIMIT,
    change: (text: string, document?: JSONContent) => {
      if (!sentIntroduction)
        setDraft(updateMemberDraft(drafts, id, text, document));
    },
    submit: async (text = draft.text) => {
      const success = await sendMemberDraft(props, text, draft.key, surface);
      if (success) setDraft({ text: "", key: crypto.randomUUID() });
      return success;
    },
  };
}

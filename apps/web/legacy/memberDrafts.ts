import type { JSONContent } from "@tiptap/core";
import type { MemberCommand } from "../../../shared/memberProtocol.mjs";

export type MemberDraft = { text: string; key: string; document?: JSONContent };
export type MemberComposerSurface = "profile" | "inline";

export interface MemberComposerProps {
  target: string;
  introduction?: boolean;
  sentIntroduction?: { text: string; nickname: string };
  drafts: Map<string, MemberDraft>;
  busy: boolean;
  onSend: (command: MemberCommand) => Promise<boolean>;
}

export const memberDraftId = (
  target: string,
  introduction: boolean,
  surface: MemberComposerSurface = "profile",
) => {
  const kind = introduction ? "intro" : "message";
  return surface === "inline" ? `${target}:${kind}` : `${kind}:${target}`;
};

export function updateMemberDraft(
  drafts: Map<string, MemberDraft>,
  id: string,
  text: string,
  document?: JSONContent,
): MemberDraft {
  const previous = drafts.get(id);
  const unchanged = previous?.text === text;
  const savedDocument = document ?? (unchanged ? previous.document : undefined);
  const draft: MemberDraft = {
    text,
    key: unchanged ? previous.key : crypto.randomUUID(),
    ...(savedDocument ? { document: savedDocument } : {}),
  };
  drafts.set(id, draft);
  return draft;
}

export async function sendMemberDraft(
  {
    target,
    introduction = false,
    sentIntroduction,
    drafts,
    busy,
    onSend,
  }: MemberComposerProps,
  text: string,
  fallbackKey: string,
  surface: MemberComposerSurface = "profile",
): Promise<boolean> {
  if (!text.trim() || busy || sentIntroduction) return false;
  const id = memberDraftId(target, introduction, surface);
  const key = drafts.get(id)?.key ?? fallbackKey;
  const success = await onSend(
    introduction
      ? { action: "introduction", target, text }
      : { action: "send", target, text, key },
  );
  if (success) drafts.delete(id);
  return success;
}

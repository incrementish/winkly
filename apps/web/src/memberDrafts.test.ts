import { describe, expect, it, vi } from "vitest";
import {
  memberDraftId,
  sendMemberDraft,
  updateMemberDraft,
  type MemberDraft,
  type MemberComposerSurface,
} from "./memberDrafts";

describe("member drafts", () => {
  it("preserves retry keys and rich content until the message text changes", () => {
    const drafts = new Map<string, MemberDraft>();
    const id = memberDraftId("member-a", false);
    const document = { type: "doc", content: [{ type: "paragraph" }] };
    const first = updateMemberDraft(drafts, id, "hello", document);
    const unchanged = updateMemberDraft(drafts, id, "hello");
    expect(unchanged).toEqual(first);

    const changed = updateMemberDraft(drafts, id, "edited");
    expect(changed.key).not.toBe(first.key);
    expect(changed.document).toBeUndefined();
    expect(drafts.get(id)).toEqual(changed);
  });

  it.each([
    { introduction: false, surface: "profile" },
    { introduction: true, surface: "profile" },
    { introduction: false, surface: "inline" },
    { introduction: true, surface: "inline" },
  ] satisfies { introduction: boolean; surface: MemberComposerSurface }[])(
    "retains failed drafts and clears only the successful composer ($surface, introduction: $introduction)",
    async ({ introduction, surface }) => {
      const drafts = new Map<string, MemberDraft>();
      const id = memberDraftId("member-a", introduction, surface);
      const draft = updateMemberDraft(drafts, id, "hello");
      const otherId = memberDraftId(
        "member-a",
        introduction,
        surface === "profile" ? "inline" : "profile",
      );
      const other = updateMemberDraft(drafts, otherId, "other message");
      const onSend = vi
        .fn()
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true);
      const props = {
        target: "member-a",
        introduction,
        drafts,
        busy: false,
        onSend,
      };

      expect(
        await sendMemberDraft(props, draft.text, "fallback", surface),
      ).toBe(false);
      expect(drafts.get(id)).toEqual(draft);
      expect(
        await sendMemberDraft(props, draft.text, "fallback", surface),
      ).toBe(true);
      expect(onSend.mock.calls[1][0]).toEqual(
        introduction
          ? { action: "introduction", target: "member-a", text: "hello" }
          : {
              action: "send",
              target: "member-a",
              text: "hello",
              key: draft.key,
            },
      );
      expect(onSend.mock.calls[0][0]).toEqual(onSend.mock.calls[1][0]);
      expect(drafts.has(id)).toBe(false);
      expect(drafts.get(otherId)).toEqual(other);
    },
  );
});

import { describe, expect, it, vi } from "vitest";
import {
  memberDraftId,
  sendMemberDraft,
  updateMemberDraft,
  type MemberDraft,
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

  it.each([false, true])(
    "retains failed drafts and clears only a successful target (introduction: %s)",
    async (introduction) => {
      const drafts = new Map<string, MemberDraft>();
      const id = memberDraftId("member-a", introduction);
      const draft = updateMemberDraft(drafts, id, "hello");
      const otherId = memberDraftId("member-b", introduction);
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

      expect(await sendMemberDraft(props, draft.text, "fallback")).toBe(false);
      expect(drafts.get(id)).toEqual(draft);
      expect(await sendMemberDraft(props, draft.text, "fallback")).toBe(true);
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

import type { Editor } from "@tiptap/core";
import { useCallback, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useComposer } from "../../../chat/useComposer";
import { useMemberDraft } from "../../../chat/useMemberDraft";
import type { TypingApi } from "../../../chat/useTyping";
import type { MemberComposerProps } from "../../../memberDrafts";
import { Button } from "../../ui/Button/Button";
import { ComposerBar } from "../ComposerBar/ComposerBar";
import { Textarea } from "../../ui/Field/Field";
import { TypingIndicator } from "../TypingIndicator/TypingIndicator";

export function MemberComposer(props: MemberComposerProps) {
  const { introduction = false, sentIntroduction, busy } = props;
  const { t } = useTranslation();
  const id = useId();
  const { text, maximum, change, submit } = useMemberDraft(props, "profile");
  return (
    <form
      className="space-y-2"
      onSubmit={async (event) => {
        event.preventDefault();
        await submit();
      }}
    >
      <label className="block text-sm">
        <span className={introduction ? "sr-only" : undefined}>
          {t(introduction ? "members.introduction" : "members.message")}
        </span>
        <Textarea
          className={`${introduction ? "block p-3" : "mt-1 p-2"} min-h-24 disabled:resize-none disabled:cursor-not-allowed disabled:opacity-60`}
          aria-describedby={
            introduction && !sentIntroduction ? `${id}-hint` : undefined
          }
          maxLength={maximum}
          value={text}
          onChange={(event) => change(event.target.value)}
          placeholder={
            introduction ? t("members.introductionPlaceholder") : undefined
          }
          disabled={busy || Boolean(sentIntroduction)}
        />
      </label>
      {introduction && !sentIntroduction && (
        <p id={`${id}-hint`} className="text-xs text-neutral-400">
          {t("members.introductionExplanation")}
        </p>
      )}
      {sentIntroduction ? (
        <p
          role="status"
          className="ml-auto text-right text-sm text-neutral-400"
        >
          {t("members.introductionSent", {
            name: sentIntroduction.nickname,
          })}
        </p>
      ) : (
        <Button
          type="submit"
          variant="primary"
          loading={busy}
          disabled={!text.trim()}
          aria-label={introduction ? t("members.sendIntroduction") : undefined}
        >
          {t("members.send")}
        </Button>
      )}
    </form>
  );
}

export function MemberInlineComposer(
  props: MemberComposerProps & { typing?: TypingApi },
) {
  const { introduction = false, sentIntroduction, busy, typing } = props;
  const { t } = useTranslation();
  const id = useId();
  const { initial, maximum, change, submit } = useMemberDraft(props, "inline");
  const editor = useRef<Editor | null>(null);
  const restored = useRef<Editor | null>(null);
  const base = useComposer(undefined, undefined, maximum);
  const baseAttach = base.attach;
  const attach = useCallback(
    (next: Editor | null) => {
      editor.current = next;
      baseAttach(next);
      if (!next || restored.current === next) return;
      restored.current = next;
      const lines = initial.text.split("\n");
      next.commands.setContent(
        initial.document ?? {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: lines.flatMap((line, index) => [
                ...(index ? [{ type: "hardBreak" }] : []),
                ...(line ? [{ type: "text", text: line }] : []),
              ]),
            },
          ],
        },
      );
    },
    [baseAttach, initial],
  );
  const composer = {
    ...base,
    attach,
    setText: (text: string, message = text) => {
      base.setText(text, message);
      change(message, editor.current?.getJSON());
    },
  };
  return (
    <ComposerBar
      composer={composer}
      id={`member-message-${id}`}
      label={t(introduction ? "members.introduction" : "members.message")}
      descriptionId={
        introduction && !sentIntroduction ? `${id}-hint` : undefined
      }
      sendLabel={introduction ? t("members.sendIntroduction") : undefined}
      placeholder={t(
        introduction
          ? "members.introductionPlaceholder"
          : "room.messagePlaceholder",
      )}
      disabled={busy || Boolean(sentIntroduction)}
      typing={
        typing && !introduction
          ? { update: typing.update, toGuestId: props.target }
          : undefined
      }
      above={
        sentIntroduction ? (
          <p role="status" className="text-sm text-neutral-400">
            {t("members.introductionSent", { name: sentIntroduction.nickname })}
          </p>
        ) : introduction ? (
          <p id={`${id}-hint`} className="text-xs text-neutral-400">
            {t("members.introductionExplanation")}
          </p>
        ) : (
          <TypingIndicator
            writers={
              typing?.writers.filter(
                (writer) => writer.guestId === props.target,
              ) ?? []
            }
          />
        )
      }
      onSubmit={async (event) => {
        event.preventDefault();
        if (await submit(composer.message)) base.clear();
      }}
    />
  );
}

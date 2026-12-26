import type { FormEventHandler, ReactNode, Ref } from "react";
import { Send, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Partner } from "../../../../../legacy/chat/direct";
import { AttachmentPicker } from "../AttachmentPicker/AttachmentPicker";
import {
  PrototypeMessageInput,
  type PrototypeMessageInputHandle,
} from "./PrototypeMessageInput";

export function MessageComposer({
  conversationKey,
  name,
  value,
  onChange,
  onSubmit,
  onEmoji,
  onGif,
  onYouTube,
  needsIntroduction,
  people,
  labelForPerson,
  inputRef,
  reply,
  onCancelReply,
  disabled = false,
  allowImages = true,
  maxLength,
}: {
  conversationKey: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onEmoji: (emoji: string) => void;
  onGif: (url: string) => void;
  onYouTube: (url: string) => void;
  needsIntroduction: boolean;
  people: Partner[];
  labelForPerson?: (id: string) => string;
  inputRef?: Ref<PrototypeMessageInputHandle>;
  reply?: ReactNode;
  onCancelReply?: () => void;
  disabled?: boolean;
  allowImages?: boolean;
  maxLength?: number;
}) {
  const { t } = useTranslation("prototype");
  return (
    <>
      {reply && (
        <div className="reply-composer flex items-center gap-2 border-0 border-t border-solid border-border-divider px-4 pt-2 [&_.message-quote]:m-0 [&_.message-quote]:flex-1">
          {reply}
          <button
            type="button"
            className="grid size-8 shrink-0 place-items-center rounded-full border-0 bg-transparent p-0 text-text-subtle hover:bg-surface-option-selected focus-visible:bg-surface-option-selected"
            aria-label={t("cancelReply")}
            onClick={onCancelReply}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      )}
      <form
        className={`composer flex items-center gap-2 border-0 ${reply ? "" : "border-t"} border-solid border-border-divider px-4 py-2.5 chat-mobile:px-3 chat-mobile:pt-2 chat-mobile:pb-safe-area-mobile`}
        onSubmit={onSubmit}
      >
        <AttachmentPicker
          key={`${conversationKey}-${disabled}`}
          onEmoji={onEmoji}
          onGif={onGif}
          onYouTube={onYouTube}
          disabled={disabled}
          allowImages={allowImages}
        />
        <label id="message-label" className="sr-only" htmlFor="message">
          {t("messagePerson", { name })}
        </label>
        <PrototypeMessageInput
          key={`message-${conversationKey}`}
          ref={inputRef}
          value={value}
          onChange={onChange}
          placeholder={
            needsIntroduction
              ? t("introductionPlaceholder")
              : t("messagePlaceholder")
          }
          labelForPerson={labelForPerson}
          people={people}
          disabled={disabled}
          maxLength={maxLength}
        />
        <button
          type="submit"
          className="grid size-control place-items-center border-0 bg-transparent p-0 text-attachment-accent disabled:cursor-default disabled:opacity-40"
          disabled={disabled || !value.trim()}
          aria-label={t(needsIntroduction ? "sendRequest" : "sendMessage")}
        >
          <Send size={20} />
        </button>
      </form>
    </>
  );
}

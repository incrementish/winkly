import type { FormEventHandler, ReactNode, Ref } from "react";
import { Send, X } from "lucide-react";
import type { Partner } from "../../../../../src/chat/direct";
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
  needsIntroduction,
  people,
  labelForPerson,
  inputRef,
  reply,
  onCancelReply,
}: {
  conversationKey: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onEmoji: (emoji: string) => void;
  needsIntroduction: boolean;
  people: Partner[];
  labelForPerson?: (id: string) => string;
  inputRef?: Ref<PrototypeMessageInputHandle>;
  reply?: ReactNode;
  onCancelReply: () => void;
}) {
  return (
    <>
      {reply && (
        <div className="reply-composer flex items-center gap-2 border-0 border-t border-solid border-border-divider px-4 pt-2">
          {reply}
          <button
            type="button"
            aria-label="Cancel reply"
            onClick={onCancelReply}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      )}
      <form
        className="composer flex items-center gap-2 border-0 border-t border-solid border-border-divider px-4 py-2.5"
        onSubmit={onSubmit}
      >
        <AttachmentPicker key={conversationKey} onEmoji={onEmoji} />
        <label id="message-label" className="sr-only" htmlFor="message">
          Message {name}
        </label>
        <PrototypeMessageInput
          key={`message-${conversationKey}`}
          ref={inputRef}
          value={value}
          onChange={onChange}
          placeholder={
            needsIntroduction
              ? "Say hello or mention a shared interest..."
              : "Write a message..."
          }
          labelForPerson={labelForPerson}
          people={people}
        />
        <button
          type="submit"
          className="send-button"
          disabled={!value.trim()}
          aria-label={
            needsIntroduction ? "Send message request" : "Send message"
          }
        >
          <Send size={20} />
        </button>
      </form>
    </>
  );
}

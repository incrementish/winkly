import type { ComponentProps } from "react";
import { Flag, Reply } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ReactionPicker } from "../ReactionPicker/ReactionPicker";
import { MessageActionsFrame } from "./MessageActionsFrame";

function MessageActionButton({
  children,
  ...props
}: Omit<ComponentProps<"button">, "className" | "type">) {
  return (
    <button
      {...props}
      type="button"
      className="grid size-reaction-button place-items-center rounded-full border-0 bg-transparent p-0 text-reaction! text-text-reaction-icon hover:not-disabled:bg-surface-selected data-open:bg-surface-selected aria-pressed:bg-surface-selected disabled:cursor-not-allowed disabled:text-text-disabled"
    >
      {children}
    </button>
  );
}

export function MessageActions({
  time,
  timeId,
  own,
  readOnly,
  reactions,
  onToggleReaction,
  onReply,
  onReport,
  allowOwnReaction = false,
  disabled = false,
  tabIndex = -1,
}: {
  time: string;
  timeId: string;
  own: boolean;
  readOnly: boolean;
  reactions: string[];
  onToggleReaction: (emoji: string) => void;
  onReply?: () => void;
  onReport?: () => void;
  allowOwnReaction?: boolean;
  disabled?: boolean;
  tabIndex?: number;
}) {
  const { t } = useTranslation("prototype");
  const canReact = !readOnly && (!own || allowOwnReaction);
  const canReport = !own && !!onReport;
  return (
    <MessageActionsFrame
      time={time}
      timeId={timeId}
      compact={readOnly && !own}
      label={t(readOnly ? "messageActions" : "messageReactionsActions")}
    >
      {(canReact || canReport) && (
        <>
          {canReact && (
            <>
              {["👍", "❤️", "😆", "😮"].map((emoji) => (
                <MessageActionButton
                  key={emoji}
                  tabIndex={tabIndex}
                  aria-label={t("reactWith", { name: emoji })}
                  aria-pressed={reactions.includes(emoji)}
                  disabled={disabled}
                  onClick={() => onToggleReaction(emoji)}
                >
                  {emoji}
                </MessageActionButton>
              ))}
              <ReactionPicker
                selected={reactions}
                onToggle={onToggleReaction}
                tabIndex={tabIndex}
                disabled={disabled}
              />
              {onReply && (
                <MessageActionButton
                  tabIndex={-1}
                  aria-label={t("replyToMessage")}
                  title={t("replyToMessage")}
                  onClick={onReply}
                >
                  <Reply size={18} aria-hidden="true" />
                </MessageActionButton>
              )}
            </>
          )}
          {canReport && (
            <MessageActionButton
              tabIndex={tabIndex}
              aria-label={t("reportMessage")}
              title={t("reportMessage")}
              onClick={onReport}
            >
              <Flag size={18} aria-hidden="true" />
            </MessageActionButton>
          )}
        </>
      )}
    </MessageActionsFrame>
  );
}

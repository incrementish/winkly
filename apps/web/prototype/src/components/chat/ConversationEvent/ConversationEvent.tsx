import { Ban, Flag } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

export type ConversationEventData = {
  kind:
    | "blocked"
    | "unblocked"
    | "blocked-by"
    | "unblocked-by"
    | "person-reported"
    | "message-reported"
    | "person-report-withdrawn"
    | "message-report-withdrawn";
  sentAt: string;
  messageText?: string;
  sourceRoom?: string;
};

export function ConversationEvent({
  event,
  name,
  label,
  timestamp,
}: {
  event: ConversationEventData;
  name: string;
  label?: string;
  timestamp?: ReactNode;
}) {
  const { t } = useTranslation("prototype");
  const labels: Record<ConversationEventData["kind"], string> = {
    blocked: t("youBlocked", { name }),
    unblocked: t("youUnblocked", { name }),
    "blocked-by": t("personBlockedYou", { name }),
    "unblocked-by": t("personUnblockedYou", { name }),
    "person-reported": t("youReportedBlocked", { name }),
    "message-reported": t("reportedMessageAndBlocked", { name }),
    "person-report-withdrawn": t("withdrewPersonReport", { name }),
    "message-report-withdrawn": t("withdrewMessageReport", { name }),
  };
  const Icon = event.kind.includes("report") ? Flag : Ban;

  return (
    <div className="conversation-event my-2.5 flex w-event-width self-center gap-inline rounded-event border border-solid border-border-event bg-surface-event px-3 py-2.5 text-label leading-context text-text-event">
      <Icon
        size={15}
        aria-hidden="true"
        className="mt-0.5 shrink-0 text-text-event-icon"
      />
      <div>
        <p className="m-0">{label ?? labels[event.kind]}</p>
        {event.sourceRoom && (
          <p className="m-0 mt-1! text-caption text-text-secondary">
            {t("fromGeneralChat", { room: event.sourceRoom })}
          </p>
        )}
        {event.messageText && (
          <blockquote className="mx-0 my-inline-compact border-0 border-l-2 border-solid border-border-quote-accent pl-inline whitespace-pre-wrap text-text-secondary wrap-anywhere">
            {event.messageText}
          </blockquote>
        )}
        <span className="mt-1 block text-micro text-text-faint">
          {timestamp ?? event.sentAt}
        </span>
      </div>
    </div>
  );
}

import { Ban, Flag } from "lucide-react";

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
}: {
  event: ConversationEventData;
  name: string;
}) {
  const labels: Record<ConversationEventData["kind"], string> = {
    blocked: `You blocked ${name}.`,
    unblocked: `You unblocked ${name}.`,
    "blocked-by": `${name} blocked you.`,
    "unblocked-by": `${name} unblocked you.`,
    "person-reported": `You reported and blocked ${name}.`,
    "message-reported": `You reported a message from ${name} and blocked them.`,
    "person-report-withdrawn": `You withdrew your report about ${name} and unblocked them.`,
    "message-report-withdrawn": `You withdrew your report about a message from ${name} and unblocked them.`,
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
        <p className="m-0">{labels[event.kind]}</p>
        {event.sourceRoom && (
          <p className="m-0 mt-1! text-caption text-text-secondary">
            From general chat: {event.sourceRoom}
          </p>
        )}
        {event.messageText && (
          <blockquote className="mx-0 my-inline-compact border-0 border-l-2 border-solid border-border-quote-accent pl-inline whitespace-pre-wrap text-text-secondary wrap-anywhere">
            {event.messageText}
          </blockquote>
        )}
        <span className="mt-1 block text-micro text-text-faint">
          {event.sentAt}
        </span>
      </div>
    </div>
  );
}

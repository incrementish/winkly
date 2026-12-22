type ConversationNoticeProps =
  | {
      kind: "read-only";
      name: string;
      blocked: boolean;
      reported: boolean;
      blockedByPerson: boolean;
      onAction: () => void;
    }
  | {
      kind: "incoming" | "outgoing" | "declined";
      name: string;
      onRespond: (accept: boolean) => void;
    };

export function ConversationNotice(props: ConversationNoticeProps) {
  if (props.kind === "read-only") {
    return (
      <div
        className="read-only-notice grid gap-1.5 border-0 border-t border-solid border-surface-hover bg-surface-warning px-4 pt-3 pb-safe-area-bottom text-label text-text-warning"
        role="status"
      >
        {(props.reported || props.blocked) && (
          <div className="flex items-center justify-between gap-3">
            <p>
              {props.reported
                ? `You reported and blocked ${props.name}.`
                : `You blocked ${props.name}.`}
            </p>
            <button
              type="button"
              className="shrink-0 rounded-lg border-0 bg-surface-hover px-3 py-control-inset-compact text-text-primary hover:bg-surface-active"
              onClick={props.onAction}
            >
              {props.reported ? "View report" : "Unblock"}
            </button>
          </div>
        )}
        {props.blockedByPerson && (
          <p>{props.name} blocked you. Only they can unblock you.</p>
        )}
        <p>Messages and reactions are unavailable.</p>
      </div>
    );
  }

  return (
    <div
      className="request-notice flex flex-wrap items-center justify-between gap-2.5 border-0 border-t border-solid border-border-divider bg-surface-request px-4 py-2.5 text-label text-text-request chat-mobile:px-3 chat-mobile:pt-2 chat-mobile:pb-safe-area-mobile"
      role="status"
    >
      {props.kind === "incoming" ? (
        <>
          <p>Accept this request to start chatting.</p>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-lg border-0 bg-surface-hover px-3 py-control-inset-compact text-text-primary hover:bg-surface-active"
              onClick={() => props.onRespond(true)}
            >
              Accept
            </button>
            <button
              type="button"
              className="rounded-lg border-0 bg-surface-hover px-3 py-control-inset-compact text-text-primary hover:bg-surface-active"
              onClick={() => props.onRespond(false)}
            >
              Decline
            </button>
          </div>
        </>
      ) : props.kind === "declined" ? (
        <>
          <p>You declined this request.</p>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-lg border-0 bg-surface-hover px-3 py-control-inset-compact text-text-primary hover:bg-surface-active"
              onClick={() => props.onRespond(true)}
            >
              Allow messages
            </button>
          </div>
        </>
      ) : (
        <p>Request sent. Awaiting a response from {props.name}.</p>
      )}
    </div>
  );
}

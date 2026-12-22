import type { ReactNode } from "react";

type HistoryControlsProps =
  | { direction: "beginning" }
  | { direction: "older" | "newer"; remaining: number; onLoad: () => void }
  | { direction: "latest"; onLoad: () => void };

function HistoryButton({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="rounded-lg border border-solid border-border-history bg-surface-history px-3 py-2 text-label! text-text-history hover:bg-surface-history-hover"
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function HistoryControls(props: HistoryControlsProps) {
  if (props.direction === "latest") {
    return (
      <div className="flex flex-wrap items-center justify-center gap-2.5 border-0 border-t border-solid border-border-history-jump bg-surface-history-jump px-3 py-2 text-caption text-text-history-jump">
        <span>Viewing older messages</span>
        <HistoryButton onClick={props.onLoad}>Jump to latest</HistoryButton>
      </div>
    );
  }

  return (
    <div className="history-controls grid justify-items-center gap-2 py-4 text-center text-caption text-text-mention">
      {props.direction !== "newer" && (
        <p>Rooms keep the latest 500 messages.</p>
      )}
      {props.direction === "beginning" ? (
        <p>You've reached the beginning of available history.</p>
      ) : (
        <HistoryButton onClick={props.onLoad}>
          Load {Math.min(50, props.remaining)} {props.direction} messages
        </HistoryButton>
      )}
    </div>
  );
}

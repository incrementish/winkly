type HistoryControlsProps =
  | { direction: "beginning" }
  | { direction: "older" | "newer"; remaining: number; onLoad: () => void };

export function HistoryControls(props: HistoryControlsProps) {
  return (
    <div className="history-controls grid justify-items-center gap-2 py-4 text-center text-caption text-text-mention">
      {props.direction !== "newer" && (
        <p>Rooms keep the latest 500 messages.</p>
      )}
      {props.direction === "beginning" ? (
        <p>You've reached the beginning of available history.</p>
      ) : (
        <button
          type="button"
          className="rounded-lg border border-solid border-border-history bg-surface-history px-3 py-2 text-label! text-text-history hover:bg-surface-history-hover"
          onClick={props.onLoad}
        >
          Load {Math.min(50, props.remaining)} {props.direction} messages
        </button>
      )}
    </div>
  );
}

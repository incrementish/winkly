type HistoryControlsProps =
  | { direction: "beginning" }
  | { direction: "older" | "newer"; remaining: number; onLoad: () => void };

export function HistoryControls(props: HistoryControlsProps) {
  return (
    <div className="history-controls grid justify-items-center gap-2 py-4 text-center text-[12px] text-[#c1c2c7]">
      {props.direction !== "newer" && (
        <p>Rooms keep the latest 500 messages.</p>
      )}
      {props.direction === "beginning" ? (
        <p>You've reached the beginning of available history.</p>
      ) : (
        <button
          type="button"
          className="rounded-lg border border-solid border-[#736995] bg-[#45414f] px-3 py-2 text-[13px]! text-[#e0d9ff] hover:bg-[#565063]"
          onClick={props.onLoad}
        >
          Load {Math.min(50, props.remaining)} {props.direction} messages
        </button>
      )}
    </div>
  );
}

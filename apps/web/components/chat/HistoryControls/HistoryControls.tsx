import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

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
  const { t } = useTranslation("prototype");
  if (props.direction === "latest") {
    return (
      <div className="flex flex-wrap items-center justify-center gap-2.5 border-0 border-t border-solid border-border-history-jump bg-surface-history-jump px-3 py-2 text-caption text-text-history-jump">
        <span>{t("viewingOlder")}</span>
        <HistoryButton onClick={props.onLoad}>{t("jumpLatest")}</HistoryButton>
      </div>
    );
  }

  return (
    <div className="history-controls grid justify-items-center gap-2 py-4 text-center text-caption text-text-mention">
      {props.direction !== "newer" && <p>{t("roomHistoryLimit")}</p>}
      {props.direction === "beginning" ? (
        <p>{t("historyBeginning")}</p>
      ) : (
        <HistoryButton onClick={props.onLoad}>
          {t(props.direction === "older" ? "loadOlder" : "loadNewer", {
            count: Math.min(50, props.remaining),
          })}
        </HistoryButton>
      )}
    </div>
  );
}

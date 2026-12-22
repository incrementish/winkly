import type { MouseEvent, MouseEventHandler, ReactNode } from "react";
import { DialogTitle } from "@headlessui/react";
import { DialogClose, DialogFrame } from "../../layout/DialogFrame/DialogFrame";

export type Report = {
  scope: "person" | "message";
  messageText?: string;
  sourceRoom?: string;
};

function ReportQuote({ children }: { children: ReactNode }) {
  return (
    <blockquote className="m-0 rounded-md border-0 border-l-3 border-solid border-focus-ring bg-surface-base p-3 text-body leading-normal whitespace-pre-wrap text-text-primary wrap-anywhere">
      {children}
    </blockquote>
  );
}

function ReportAction({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: MouseEventHandler<HTMLButtonElement>;
}) {
  return (
    <button
      type="button"
      className="rounded-lg border-0 bg-dialog-action px-section-inset py-2 text-white hover:brightness-115"
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function ReportDialogFrame({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <DialogFrame
      open={open}
      onClose={onClose}
      panelClassName="report-panel grid w-dialog-profile gap-4 text-left wrap-anywhere"
    >
      <DialogClose />
      <DialogTitle className="pr-11 text-dialog-title leading-dialog-title">
        {title}
      </DialogTitle>
      {children}
    </DialogFrame>
  );
}

export function ReportDetailsDialog({
  open,
  onClose,
  onWithdraw,
  personName,
  reports,
}: {
  open: boolean;
  onClose: () => void;
  onWithdraw: () => void;
  personName?: string | null;
  reports?: Report[];
}) {
  return (
    <ReportDialogFrame
      open={open}
      onClose={onClose}
      title={<>Report about {personName}</>}
    >
      <p className="text-body leading-normal text-text-muted">
        {reports && reports.length > 1
          ? `You submitted ${reports.length} reports.`
          : reports?.[0]?.scope === "message"
            ? "You reported a message."
            : "You reported this person."}{" "}
        Withdrawing will also unblock them.
      </p>
      {reports?.map((report, index) => (
        <div key={index} className="grid gap-1.5 text-body">
          {report.scope === "person" && (
            <h3 className="text-caption font-bold text-text-muted">
              Reported person
            </h3>
          )}
          {report.sourceRoom && (
            <>
              <span className="text-caption font-bold text-text-muted">
                General chat
              </span>
              <span>{report.sourceRoom}</span>
            </>
          )}
          {report.messageText && (
            <>
              <h3 className="text-caption font-bold text-text-muted">
                Reported message
              </h3>
              <ReportQuote>{report.messageText}</ReportQuote>
            </>
          )}
        </div>
      ))}
      <div className="report-buttons flex flex-wrap justify-end gap-2">
        <ReportAction onClick={onWithdraw}>
          {reports && reports.length > 1
            ? "Withdraw reports and unblock"
            : "Withdraw and unblock"}
        </ReportAction>
      </div>
    </ReportDialogFrame>
  );
}

export function ReportConfirmationDialog({
  open,
  onClose,
  onConfirm,
  personName,
  report,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (event: MouseEvent<HTMLButtonElement>) => void;
  personName?: string | null;
  report?: Report | null;
}) {
  return (
    <ReportDialogFrame
      open={open}
      onClose={onClose}
      title={report?.scope === "message" ? "Report message" : "Report person"}
    >
      <p className="text-body leading-normal text-text-muted">
        Reporting {personName} will also block them.
      </p>
      {report?.sourceRoom && (
        <div className="grid gap-1.5 text-body">
          <span className="text-caption font-bold text-text-muted">
            General chat
          </span>
          <span>{report.sourceRoom}</span>
        </div>
      )}
      {report?.messageText && (
        <div className="grid gap-1.5 text-body">
          <h3 className="text-caption font-bold text-text-muted">
            Message to report
          </h3>
          <ReportQuote>{report.messageText}</ReportQuote>
        </div>
      )}
      <div className="report-buttons flex flex-wrap justify-end gap-2">
        <ReportAction onClick={onConfirm}>Report and block</ReportAction>
      </div>
    </ReportDialogFrame>
  );
}

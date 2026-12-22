import type { MouseEvent, ReactNode } from "react";
import {
  CloseButton,
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
} from "@headlessui/react";
import { X } from "lucide-react";
import { DialogScrollArea } from "../../layout/DialogScrollArea/DialogScrollArea";

export type Report = {
  scope: "person" | "message";
  messageText?: string;
  sourceRoom?: string;
};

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
    <Dialog open={open} onClose={onClose} className="profile-dialog">
      <DialogBackdrop className="profile-backdrop" />
      <DialogScrollArea>
        <DialogPanel className="profile-panel report-panel">
          <CloseButton className="dialog-close" aria-label="Close">
            <X size={20} aria-hidden="true" />
          </CloseButton>
          <DialogTitle>{title}</DialogTitle>
          {children}
        </DialogPanel>
      </DialogScrollArea>
    </Dialog>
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
      <p>
        {reports && reports.length > 1
          ? `You submitted ${reports.length} reports.`
          : reports?.[0]?.scope === "message"
            ? "You reported a message."
            : "You reported this person."}{" "}
        Withdrawing will also unblock them.
      </p>
      {reports?.map((report, index) => (
        <div key={index} className="grid gap-1.5 text-[14px]">
          {report.scope === "person" && (
            <h3 className="report-detail-label">Reported person</h3>
          )}
          {report.sourceRoom && (
            <>
              <span className="report-detail-label">General chat</span>
              <span>{report.sourceRoom}</span>
            </>
          )}
          {report.messageText && (
            <>
              <h3 className="report-detail-label">Reported message</h3>
              <blockquote className="report-quote">
                {report.messageText}
              </blockquote>
            </>
          )}
        </div>
      ))}
      <div className="report-buttons flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onWithdraw}>
          {reports && reports.length > 1
            ? "Withdraw reports and unblock"
            : "Withdraw and unblock"}
        </button>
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
      <p>Reporting {personName} will also block them.</p>
      {report?.sourceRoom && (
        <div className="grid gap-1.5 text-[14px]">
          <span className="report-detail-label">General chat</span>
          <span>{report.sourceRoom}</span>
        </div>
      )}
      {report?.messageText && (
        <div className="grid gap-1.5 text-[14px]">
          <h3 className="report-detail-label">Message to report</h3>
          <blockquote className="report-quote">{report.messageText}</blockquote>
        </div>
      )}
      <div className="report-buttons flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onConfirm}>
          Report and block
        </button>
      </div>
    </ReportDialogFrame>
  );
}

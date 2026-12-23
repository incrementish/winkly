import type { MouseEvent, MouseEventHandler, ReactNode } from "react";
import { DialogTitle } from "@headlessui/react";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation("prototype");
  return (
    <ReportDialogFrame
      open={open}
      onClose={onClose}
      title={t("reportAbout", { name: personName })}
    >
      <p className="text-body leading-normal text-text-muted">
        {reports && reports.length > 1
          ? t("submittedReports", { count: reports.length })
          : reports?.[0]?.scope === "message"
            ? t("reportedMessage")
            : t("reportedPerson")}{" "}
        {t("withdrawingUnblocks")}
      </p>
      {reports?.map((report, index) => (
        <div key={index} className="grid gap-1.5 text-body">
          {report.scope === "person" && (
            <h3 className="text-caption font-bold text-text-muted">
              {t("reportedPersonLabel")}
            </h3>
          )}
          {report.sourceRoom && (
            <>
              <span className="text-caption font-bold text-text-muted">
                {t("generalChat")}
              </span>
              <span>{report.sourceRoom}</span>
            </>
          )}
          {report.messageText && (
            <>
              <h3 className="text-caption font-bold text-text-muted">
                {t("reportedMessageLabel")}
              </h3>
              <ReportQuote>{report.messageText}</ReportQuote>
            </>
          )}
        </div>
      ))}
      <div className="report-buttons flex flex-wrap justify-end gap-2">
        <ReportAction onClick={onWithdraw}>
          {reports && reports.length > 1
            ? t("withdrawReports")
            : t("withdrawReport")}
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
  const { t } = useTranslation("prototype");
  return (
    <ReportDialogFrame
      open={open}
      onClose={onClose}
      title={t(report?.scope === "message" ? "reportMessage" : "reportPerson")}
    >
      <p className="text-body leading-normal text-text-muted">
        {t("reportingBlocks", { name: personName })}
      </p>
      {report?.sourceRoom && (
        <div className="grid gap-1.5 text-body">
          <span className="text-caption font-bold text-text-muted">
            {t("generalChat")}
          </span>
          <span>{report.sourceRoom}</span>
        </div>
      )}
      {report?.messageText && (
        <div className="grid gap-1.5 text-body">
          <h3 className="text-caption font-bold text-text-muted">
            {t("messageToReport")}
          </h3>
          <ReportQuote>{report.messageText}</ReportQuote>
        </div>
      )}
      <div className="report-buttons flex flex-wrap justify-end gap-2">
        <ReportAction onClick={onConfirm}>{t("reportAndBlock")}</ReportAction>
      </div>
    </ReportDialogFrame>
  );
}

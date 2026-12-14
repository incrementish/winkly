import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type {
  MessageReport,
  ReportEvidence,
} from "../../../../shared/reportDetails.mjs";
import { Button } from "./Button";
import { ErrorAlert } from "./ErrorAlert";
import { Modal } from "./Modal";

export type DetailedReport = MessageReport & {
  text?: string | null;
  sentAt?: string | null;
  messages?: ReportEvidence[];
};

export function ReportContent({ reports }: { reports: DetailedReport[] }) {
  const { t } = useTranslation();
  return (
    <>
      {!reports.length && <p>{t("peopleFilter.reportsExpired")}</p>}
      {reports.map((report, index) => (
        <section
          key={`${report.reportedAt}:${index}`}
          className="space-y-1 text-sm"
        >
          {report.messages?.length ? (
            report.messages.map((message, index) => (
              <div key={index}>
                {message.text === null ? (
                  <p>{t("report.evidenceUnavailable")}</p>
                ) : (
                  <blockquote className="whitespace-pre-wrap wrap-anywhere rounded-lg bg-neutral-800 p-3">
                    {message.text}
                  </blockquote>
                )}
                {message.sentAt && (
                  <p>{new Date(message.sentAt).toLocaleString()}</p>
                )}
              </div>
            ))
          ) : (
            <>
              {report.text === undefined && <p>{t("report.wholePerson")}</p>}
              {report.text === null && <p>{t("report.evidenceUnavailable")}</p>}
              {typeof report.text === "string" && (
                <blockquote className="whitespace-pre-wrap wrap-anywhere rounded-lg bg-neutral-800 p-3">
                  {report.text}
                </blockquote>
              )}
              {report.sentAt && (
                <p>{new Date(report.sentAt).toLocaleString()}</p>
              )}
            </>
          )}
          <p>
            {t("members.reportReason", {
              reason: t(`report.reasons.${report.reason}`),
            })}
          </p>
          {report.note && (
            <p className="whitespace-pre-wrap wrap-anywhere">{report.note}</p>
          )}
          <p>{new Date(report.reportedAt).toLocaleString()}</p>
        </section>
      ))}
    </>
  );
}

export function ReportDetails({
  title,
  reports,
  preview,
  onClose,
  onWithdraw,
  onAddMessages,
}: {
  title: string;
  reports: DetailedReport[];
  preview?: ReactNode;
  onClose: () => void;
  onWithdraw?: () => Promise<void>;
  onAddMessages?: () => void;
}) {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal open closable onClose={onClose} title={title}>
      <div className="space-y-4">
        {preview}
        <ReportContent reports={reports} />
        <ErrorAlert code={error} />
        {onAddMessages && (
          <Button onClick={onAddMessages}>{t("report.addMessages")}</Button>
        )}
        {confirm && <p>{t("peopleFilter.withdrawConfirmation")}</p>}
        {onWithdraw && (
          <Button
            loading={busy}
            onClick={async () => {
              if (!confirm) {
                setConfirm(true);
                return;
              }
              setBusy(true);
              setError(null);
              try {
                await onWithdraw();
                onClose();
              } catch (failure) {
                setError(
                  failure instanceof Error ? failure.message : "unavailable",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            {t(
              confirm
                ? "peopleFilter.confirmWithdrawal"
                : "peopleFilter.withdrawReport",
            )}
          </Button>
        )}
      </div>
    </Modal>
  );
}

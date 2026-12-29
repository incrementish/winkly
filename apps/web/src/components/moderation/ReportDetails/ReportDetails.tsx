import { useState, type ReactNode } from "react";
import { Flag, Plus, Undo2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type {
  MessageReport,
  ReportEvidence,
} from "../../../../../../shared/reportDetails.mjs";
import { Button } from "../../ui/Button/Button";
import { ErrorAlert } from "../../ui/ErrorAlert/ErrorAlert";
import { Modal } from "../../ui/Modal/Modal";
import { SectionHeading } from "../../ui/Typography/Typography";
import { AbsoluteTimestamp } from "../../ui/Timestamp/Timestamp";
import { formatDateTime } from "../../../chat/clock";
import { useTwelveHourClock } from "../../../clockPreference";

export type DetailedReport = MessageReport & {
  text?: string | null;
  sentAt?: string | null;
  messages?: ReportEvidence[];
};

export function ReportContent({ reports }: { reports: DetailedReport[] }) {
  const { t, i18n } = useTranslation();
  const twelveHour = useTwelveHourClock();
  return (
    <div className="space-y-5 divide-y divide-neutral-700/60">
      {!reports.length && <p>{t("peopleFilter.reportsExpired")}</p>}
      {reports.map((report, index) => {
        const evidence = report.messages?.length
          ? report.messages
          : report.text !== undefined
            ? [{ text: report.text, sentAt: report.sentAt }]
            : [];
        return (
          <article
            key={`${report.reportedAt}:${index}`}
            className="space-y-4 text-sm not-first:pt-5"
          >
            <header className="flex items-start gap-3">
              <Flag
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-amber-300"
              />
              <div className="space-y-1">
                <p className="font-semibold">
                  {t("members.reportReason", {
                    reason: t(`report.reasons.${report.reason}`),
                  })}
                </p>
                <p className="text-xs text-neutral-400">
                  {t("report.reportedAt", {
                    date: formatDateTime(
                      report.reportedAt,
                      i18n.resolvedLanguage,
                      twelveHour,
                    ),
                  })}
                </p>
              </div>
            </header>
            <div className="space-y-4">
              {evidence.length ? (
                <section className="space-y-2">
                  <SectionHeading>
                    {t("report.selectedMessages")}
                  </SectionHeading>
                  <div className="max-h-72 space-y-3 overflow-y-auto">
                    {evidence.map((message, index) => (
                      <figure key={index} className="space-y-2">
                        {message.text === null ? (
                          <p className="text-amber-200">
                            {t("report.evidenceUnavailable")}
                          </p>
                        ) : (
                          <blockquote className="whitespace-pre-wrap wrap-anywhere border-l-2 border-neutral-700 py-1 pl-3 text-neutral-300">
                            {message.text}
                          </blockquote>
                        )}
                        {message.sentAt && (
                          <figcaption className="pl-3 text-xs text-neutral-400">
                            <AbsoluteTimestamp sentAt={message.sentAt} />
                          </figcaption>
                        )}
                      </figure>
                    ))}
                  </div>
                </section>
              ) : (
                <p className="text-neutral-300">{t("report.wholePerson")}</p>
              )}
              {report.note && (
                <section className="space-y-2">
                  <SectionHeading>{t("report.detailsLabel")}</SectionHeading>
                  <p className="whitespace-pre-wrap wrap-anywhere leading-relaxed text-neutral-200">
                    {report.note}
                  </p>
                </section>
              )}
            </div>
          </article>
        );
      })}
    </div>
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
    <Modal
      open
      closable
      autoFocus={false}
      onClose={onClose}
      title={title}
      size="wide"
    >
      <div className="space-y-4">
        {preview}
        <ReportContent reports={reports} />
        <ErrorAlert code={error} />
        {confirm && (
          <p className="text-sm leading-relaxed text-amber-200">
            {t("peopleFilter.withdrawConfirmation")}
          </p>
        )}
        <div className="modal-actions flex flex-wrap justify-end gap-2 border-t border-neutral-700/60 pt-4">
          {onAddMessages && (
            <Button icon={Plus} disabled={busy} onClick={onAddMessages}>
              {t("report.addMessages")}
            </Button>
          )}
          {onWithdraw && (
            <Button
              icon={Undo2}
              variant={confirm ? "danger" : "secondary"}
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
      </div>
    </Modal>
  );
}

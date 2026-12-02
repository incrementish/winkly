import { Flag, X } from "lucide-react";
import { useState, type SubmitEvent } from "react";
import { useTranslation } from "react-i18next";

import {
  REPORT_REASONS,
  type ActionResult,
  type ReportReason,
} from "../chat/types";
import { useRetryCountdown } from "../chat/useRetryCountdown";
import { Button } from "./Button";
import { ErrorAlert } from "./ErrorAlert";
import { Modal } from "./Modal";
import { REPORT_NOTE_LIMIT } from "../../../../shared/reportDetails.mjs";

// Asks why a message is being reported. The caller closes it once the report went through.
export function ReportDialog({
  open,
  nickname,
  onSubmit,
  onCancel,
  disclosure,
  intro,
  submitLabel,
}: {
  // Whether it is shown; it is left in the page while it fades out.
  open: boolean;
  // Who wrote the message.
  nickname: string;
  onSubmit: (reason: ReportReason, note?: string) => Promise<ActionResult>;
  onCancel: () => void;
  disclosure?: string;
  intro?: string;
  submitLabel?: string;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState<ReportReason>("other");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ActionResult & { ok: false }>();
  useRetryCountdown(failure, setFailure);

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await onSubmit(reason, note.trim() || undefined);

    // On success the dialog is gone, so only a failure has anything left to show.
    if (!result.ok) {
      setFailure(result);
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onCancel} title={t("report.title")}>
      {(_changeView, close) => (
        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <p className="text-sm text-neutral-300">
            {intro ?? t("report.intro", { name: nickname })}
          </p>
          {disclosure && (
            <p className="text-sm text-neutral-300">{disclosure}</p>
          )}
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium">
              {t("report.reasonLabel")}
            </legend>
            {REPORT_REASONS.map((option) => (
              <label key={option} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="report-reason"
                  value={option}
                  checked={reason === option}
                  onChange={() => setReason(option)}
                  className="accent-indigo-500"
                />
                {t(`report.reasons.${option}`)}
              </label>
            ))}
          </fieldset>
          <label className="block text-sm">
            {t("report.noteLabel")}
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={REPORT_NOTE_LIMIT}
              rows={3}
              disabled={busy}
              placeholder={t("report.notePlaceholder")}
              className="mt-1 w-full resize-y rounded border border-neutral-700 bg-neutral-900 p-2"
            />
          </label>
          <p className="text-xs text-neutral-400">
            {t("report.evidenceIncluded")}
          </p>
          {failure && (
            <ErrorAlert
              code={
                failure.error === "rate_limited" && failure.retryAfterSeconds
                  ? "rate_limited_wait"
                  : failure.error
              }
              values={{ seconds: failure.retryAfterSeconds }}
            />
          )}
          <div className="modal-actions flex justify-end gap-2">
            <Button variant="ghost" icon={X} onClick={close}>
              {t("report.cancel")}
            </Button>
            <Button variant="primary" icon={Flag} type="submit" loading={busy}>
              {submitLabel ?? t("report.send")}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

import { Label, Radio, RadioGroup } from "@headlessui/react";
import { Info, TriangleAlert, X } from "lucide-react";
import { useId, useState, type ReactNode, type SubmitEvent } from "react";
import { useTranslation } from "react-i18next";

import {
  REPORT_REASONS,
  type ActionResult,
  type ReportReason,
} from "../../../chat/types";
import { useRetryCountdown } from "../../../chat/useRetryCountdown";
import { Button } from "../../ui/Button/Button";
import { ErrorAlert } from "../../ui/ErrorAlert/ErrorAlert";
import { TextareaField } from "../../ui/Field/Field";
import { Modal } from "../../ui/Modal/Modal";
import { SectionHeading } from "../../ui/Typography/Typography";
import { REPORT_NOTE_LIMIT } from "../../../../../../shared/reportDetails.mjs";

// Asks why a message is being reported. The caller closes it once the report went through.
export function ReportDialog({
  open,
  preview,
  onSubmit,
  onCancel,
  disclosure,
  intro,
  submitLabel,
  title,
  includeEvidence = true,
  submitDisabled = false,
}: {
  // Whether it is shown; it is left in the page while it fades out.
  open: boolean;
  preview?: ReactNode;
  onSubmit: (reason: ReportReason, note?: string) => Promise<ActionResult>;
  onCancel: () => void;
  disclosure?: string;
  intro?: string;
  submitLabel?: string;
  title?: string;
  includeEvidence?: boolean;
  submitDisabled?: boolean;
}) {
  const { t } = useTranslation();
  const noteId = useId();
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
    <Modal
      open={open}
      onClose={onCancel}
      title={title ?? t("report.title")}
      size="wide"
    >
      {(_changeView, close) => (
        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          {intro && <p className="text-sm text-neutral-300">{intro}</p>}
          {preview}
          <RadioGroup
            value={reason}
            onChange={setReason}
            disabled={busy}
            className="space-y-2"
          >
            <Label className="mb-3 block text-sm font-semibold">
              {t("report.reasonLabel")}
            </Label>
            {REPORT_REASONS.map((option) => (
              <Radio
                key={option}
                value={option}
                data-autofocus={reason === option || undefined}
                className="group flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm outline-none transition-colors hover:bg-white/5 data-checked:bg-indigo-500/10 data-focus:outline-2 data-focus:outline-indigo-400 data-disabled:cursor-not-allowed data-disabled:opacity-50"
              >
                <span
                  aria-hidden="true"
                  className="grid size-4 shrink-0 place-items-center rounded-full border border-neutral-400 group-data-checked:border-indigo-400"
                >
                  <span className="size-2 rounded-full bg-indigo-400 opacity-0 group-data-checked:opacity-100" />
                </span>
                {t(`report.reasons.${option}`)}
              </Radio>
            ))}
          </RadioGroup>
          <TextareaField
            id={noteId}
            label={t("report.noteLabel")}
            labelClassName="block text-sm font-semibold"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={REPORT_NOTE_LIMIT}
            rows={3}
            disabled={busy}
            placeholder={t("report.notePlaceholder")}
            className="resize-y p-2"
          />
          {!preview && includeEvidence && (
            <p className="text-xs text-neutral-400">
              {t("report.evidenceIncluded")}
            </p>
          )}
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
          {disclosure && (
            <aside className="flex items-start gap-3">
              <Info
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-neutral-400"
              />
              <div className="space-y-1">
                <SectionHeading>{t("report.privacyTitle")}</SectionHeading>
                <p className="text-xs leading-relaxed text-neutral-400">
                  {disclosure}
                </p>
              </div>
            </aside>
          )}
          <div className="modal-actions flex justify-end gap-2 border-t border-neutral-700/60 pt-4">
            <Button variant="ghost" icon={X} onClick={close}>
              {t("report.cancel")}
            </Button>
            <Button
              variant="primary"
              icon={TriangleAlert}
              type="submit"
              loading={busy}
              disabled={submitDisabled}
            >
              {submitLabel ?? t("report.send")}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

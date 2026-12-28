import { Label, Radio, RadioGroup } from "@headlessui/react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { MemberReply } from "../../../../../../shared/memberProtocol.mjs";
import {
  REPORT_MESSAGE_LIMIT,
  type ReportEvidence,
  type ReportMessageReference,
} from "../../../../../../shared/reportDetails.mjs";
import type { ActionResult, ReportReason } from "../../../chat/types";
import { ReportContent, ReportDetails } from "../ReportDetails/ReportDetails";
import { ReportDialog } from "../ReportDialog/ReportDialog";

export type PersonReport = Extract<
  MemberReply,
  { kind: "person-reports" }
>["reports"][number];
export type ReportCandidate = ReportEvidence;
export const reportReferenceKey = (message: ReportMessageReference) =>
  message.kind === "room"
    ? `${message.roomSlug}:${message.key}`
    : `private:${message.key}`;

export function normalizePersonReports(reports: PersonReport[]) {
  const canonical = new Set(
    reports
      .filter((report) => !report.legacy)
      .flatMap((report) =>
        (report.messages ?? []).map(
          (message) => `${report.target}:${reportReferenceKey(message)}`,
        ),
      ),
  );
  return reports.filter(
    (report) =>
      !report.legacy ||
      !report.messages?.every((message) =>
        canonical.has(`${report.target}:${reportReferenceKey(message)}`),
      ),
  );
}

export function PersonReportDialog({
  name,
  reports,
  candidates = [],
  selected,
  simulated = false,
  onClose,
  onSubmit,
  onWithdraw,
}: {
  name: string;
  reports: PersonReport[];
  candidates?: ReportCandidate[];
  selected?: ReportMessageReference;
  simulated?: boolean;
  onClose: () => void;
  onSubmit: (
    reason: ReportReason,
    note: string | undefined,
    messages: ReportMessageReference[],
    key: string,
  ) => Promise<ActionResult>;
  onWithdraw: () => Promise<void>;
}) {
  const { t } = useTranslation();
  // Keep opened evidence available for retries after moderation replaces the live messages.
  const [openedCandidates] = useState(candidates);
  const attempt = useRef<{ signature: string; key: string } | null>(null);
  const records = normalizePersonReports(reports);
  const reported = new Set(
    records.flatMap((report) =>
      (report.messages ?? []).map(reportReferenceKey),
    ),
  );
  const [adding, setAdding] = useState(!records.length);
  const [submitting, setSubmitting] = useState(false);
  const [scope, setScope] = useState<"person" | "messages">(
    selected ? "messages" : "person",
  );
  const [chosen, setChosen] = useState<string[]>(
    selected && !reported.has(reportReferenceKey(selected))
      ? [reportReferenceKey(selected)]
      : [],
  );
  const unique = new Map(
    [...openedCandidates, ...candidates]
      .filter((message) => message.text !== null)
      .map((message) => [reportReferenceKey(message), message]),
  );
  const available = [...unique.values()];
  const title = t("report.personTitle", { name });
  if (!adding)
    return (
      <ReportDetails
        title={title}
        reports={records}
        onClose={onClose}
        onWithdraw={onWithdraw}
        onAddMessages={
          available.some(
            (message) => !reported.has(reportReferenceKey(message)),
          )
            ? () => {
                setScope("messages");
                setAdding(true);
              }
            : undefined
        }
      />
    );
  return (
    <ReportDialog
      open
      title={title}
      intro={t("peopleFilter.reportIntro", { name })}
      disclosure={t(
        simulated ? "admin.members.disclosure" : "report.personDisclosure",
      )}
      submitLabel={t("members.reportAndBlock")}
      submitDisabled={
        scope === "messages" &&
        (!chosen.length || chosen.some((key) => !unique.has(key)))
      }
      includeEvidence={false}
      onCancel={onClose}
      preview={
        <div className="space-y-4">
          {records.length > 0 && <ReportContent reports={records} />}
          <RadioGroup
            value={scope}
            onChange={setScope}
            disabled={submitting}
            className="space-y-2"
          >
            <Label className="block text-sm font-semibold">
              {t("report.scope")}
            </Label>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["person", "messages"] as const)
                .filter((option) =>
                  option === "person" ? !records.length : available.length > 0,
                )
                .map((option) => (
                  <Radio
                    key={option}
                    value={option}
                    className="group flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm outline-none transition-colors hover:bg-white/5 data-checked:bg-indigo-500/10 data-focus:outline-2 data-focus:outline-indigo-400 data-disabled:cursor-not-allowed data-disabled:opacity-50"
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-4 shrink-0 place-items-center rounded-full border border-neutral-400 group-data-checked:border-indigo-400"
                    >
                      <span className="size-2 rounded-full bg-indigo-400 opacity-0 group-data-checked:opacity-100" />
                    </span>
                    {t(
                      option === "person"
                        ? "report.wholePerson"
                        : "report.selectedMessages",
                    )}
                  </Radio>
                ))}
            </div>
          </RadioGroup>
          {scope === "messages" && (
            <fieldset className="min-w-0 space-y-3">
              <legend className="text-sm font-semibold">
                {t("report.chooseMessages", { count: REPORT_MESSAGE_LIMIT })}
              </legend>
              <p className="text-xs text-neutral-400">
                {t("report.selectionCount", {
                  count: chosen.length,
                  limit: REPORT_MESSAGE_LIMIT,
                })}
              </p>
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {available.map((message) => {
                  const key = reportReferenceKey(message);
                  const checked = chosen.includes(key);
                  const alreadyReported = reported.has(key);
                  return (
                    <label
                      key={key}
                      className={`flex cursor-pointer items-start gap-3 rounded-md px-2 py-3 text-sm transition-colors has-disabled:cursor-not-allowed ${checked ? "bg-indigo-500/10" : "hover:bg-white/5"}`}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 shrink-0 accent-indigo-400"
                        checked={checked}
                        disabled={
                          submitting ||
                          (!checked &&
                            (alreadyReported ||
                              chosen.length >= REPORT_MESSAGE_LIMIT))
                        }
                        onChange={(event) =>
                          setChosen((current) =>
                            event.target.checked
                              ? [...current, key]
                              : current.filter((value) => value !== key),
                          )
                        }
                        aria-label={message.text ?? undefined}
                      />
                      <span className="min-w-0">
                        <span className="block whitespace-pre-wrap wrap-anywhere text-neutral-200">
                          {message.text}
                        </span>
                        {message.sentAt && (
                          <time
                            dateTime={message.sentAt}
                            className="mt-2 block text-xs text-neutral-400"
                          >
                            {new Date(message.sentAt).toLocaleString()}
                          </time>
                        )}
                        {alreadyReported && (
                          <span className="mt-2 inline-block rounded bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-300">
                            {t("peopleFilter.reported")}
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
        </div>
      }
      onSubmit={async (reason, note) => {
        if (scope === "messages" && !chosen.length)
          return { ok: false, error: "invalid_report" };
        if (scope === "messages" && chosen.some((key) => !unique.has(key)))
          return { ok: false, error: "message_not_found" };
        const messages: ReportMessageReference[] =
          scope === "messages"
            ? available
                .filter((message) =>
                  chosen.includes(reportReferenceKey(message)),
                )
                .map(
                  ({ text: _text, sentAt: _sentAt, ...reference }) => reference,
                )
            : [];
        const signature = JSON.stringify({ reason, note, messages });
        if (attempt.current?.signature !== signature)
          attempt.current = { signature, key: crypto.randomUUID() };
        setSubmitting(true);
        try {
          return await onSubmit(reason, note, messages, attempt.current.key);
        } finally {
          setSubmitting(false);
        }
      }}
    />
  );
}

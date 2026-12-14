import { Label, Radio, RadioGroup } from "@headlessui/react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { MemberReply } from "../../../../shared/memberProtocol.mjs";
import {
  REPORT_MESSAGE_LIMIT,
  type ReportEvidence,
  type ReportMessageReference,
} from "../../../../shared/reportDetails.mjs";
import type { ActionResult, ReportReason } from "../chat/types";
import { ReportContent, ReportDetails } from "./ReportDetails";
import { ReportDialog } from "./ReportDialog";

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
        <div className="space-y-3">
          {records.length > 0 && <ReportContent reports={records} />}
          <RadioGroup value={scope} onChange={setScope} disabled={submitting}>
            <Label className="block text-sm font-medium">
              {t("report.scope")}
            </Label>
            {!records.length && (
              <Radio
                value="person"
                className="cursor-pointer rounded-md p-2 text-sm data-checked:bg-indigo-600"
              >
                {t("report.wholePerson")}
              </Radio>
            )}
            {available.length > 0 && (
              <Radio
                value="messages"
                className="cursor-pointer rounded-md p-2 text-sm data-checked:bg-indigo-600"
              >
                {t("report.selectedMessages")}
              </Radio>
            )}
          </RadioGroup>
          {scope === "messages" && (
            <fieldset className="space-y-2">
              <legend className="text-sm text-neutral-300">
                {t("report.chooseMessages", { count: REPORT_MESSAGE_LIMIT })}
              </legend>
              {available.map((message) => {
                const key = reportReferenceKey(message);
                const checked = chosen.includes(key);
                const alreadyReported = reported.has(key);
                return (
                  <label
                    key={key}
                    className="flex gap-2 rounded-lg bg-neutral-800 p-3 text-sm"
                  >
                    <input
                      type="checkbox"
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
                    <span className="min-w-0 whitespace-pre-wrap wrap-anywhere">
                      {message.text}
                      {alreadyReported && (
                        <span className="ml-2 text-amber-400">
                          {t("peopleFilter.reported")}
                        </span>
                      )}
                    </span>
                  </label>
                );
              })}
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

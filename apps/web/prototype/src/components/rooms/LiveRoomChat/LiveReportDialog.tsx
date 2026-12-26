import { DialogTitle } from "@headlessui/react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import {
  REPORT_MESSAGE_LIMIT,
  REPORT_NOTE_LIMIT,
  type ReportMessageReference,
} from "../../../../../../../shared/reportDetails.mjs";
import {
  REPORT_REASONS,
  type ActionResult,
  type ReportReason,
} from "../../../../../legacy/chat/types";
import { useRetryCountdown } from "../../../../../legacy/chat/useRetryCountdown";
import {
  normalizePersonReports,
  reportReferenceKey,
  type PersonReport,
} from "../../../../../legacy/components/PersonReportDialog";
import {
  memberAction,
  type MemberRequest,
} from "../../../../../legacy/memberApi";
import { DialogClose, DialogFrame } from "../../layout/DialogFrame/DialogFrame";
import { ScrollArea } from "../../layout/ScrollArea/ScrollArea";

export type LiveReportSelection = {
  target: string;
  name: string;
  roomSlug: string;
  candidates: {
    kind: "room";
    roomSlug: string;
    key: string;
    text: string | null;
    sentAt: string | null;
  }[];
  selected?: string;
};

type ReportMessages = (
  slug: string,
  ids: string[],
  reason: ReportReason,
  note: string | undefined,
  key: string,
) => Promise<ActionResult>;

export function LiveReportDialog({
  selection,
  credential,
  reportMessages,
  onChanged,
  onClose,
}: {
  selection: LiveReportSelection;
  credential: string;
  reportMessages: ReportMessages;
  onChanged: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("prototype");
  const request = useMemo<MemberRequest>(
    () => (command, signal) => memberAction(credential, command, signal),
    [credential],
  );
  const [reports, setReports] = useState<PersonReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    const load = async () => {
      const values: PersonReport[] = [];
      let page = 1;
      let more = true;
      while (more) {
        const result = await request(
          { action: "person-reports", page },
          controller.signal,
        );
        if (result.kind !== "person-reports") throw new Error("unavailable");
        values.push(...result.reports);
        more = result.nextPage;
        page += 1;
      }
      if (!controller.signal.aborted) setReports(values);
    };
    void load()
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [request, retry]);

  if (loading || error)
    return (
      <DialogFrame
        open
        onClose={onClose}
        panelClassName="w-dialog-profile text-left"
      >
        <DialogClose />
        <DialogTitle className="pr-11 text-dialog-title">
          {t("reportAbout", { name: selection.name })}
        </DialogTitle>
        {loading ? (
          <p role="status">{t("liveReportsLoading")}</p>
        ) : (
          <div role="alert">
            <p>{t("liveReportsError")}</p>
            <button
              type="button"
              onClick={() => setRetry((value) => value + 1)}
            >
              {t("liveRoomsRetry")}
            </button>
          </div>
        )}
      </DialogFrame>
    );

  return (
    <ReportForm
      selection={selection}
      reports={normalizePersonReports(reports).filter(
        (report) => report.target === selection.target,
      )}
      request={request}
      reportMessages={reportMessages}
      onChanged={onChanged}
      onClose={onClose}
    />
  );
}

function ReportForm({
  selection,
  reports,
  request,
  reportMessages,
  onChanged,
  onClose,
}: {
  selection: LiveReportSelection;
  reports: PersonReport[];
  request: MemberRequest;
  reportMessages: ReportMessages;
  onChanged: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("prototype");
  const [adding, setAdding] = useState(reports.length === 0);
  const [scope, setScope] = useState<"person" | "messages">(
    selection.selected ? "messages" : "person",
  );
  const reported = new Set(
    reports.flatMap((report) =>
      (report.messages ?? []).map(reportReferenceKey),
    ),
  );
  const [chosen, setChosen] = useState<string[]>(
    selection.selected &&
      !reported.has(`${selection.roomSlug}:${selection.selected}`)
      ? [selection.selected]
      : [],
  );
  const [reason, setReason] = useState<ReportReason>("other");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [blockApplied, setBlockApplied] = useState(false);
  const [failure, setFailure] = useState<
    (ActionResult & { ok: false }) | undefined
  >();
  useRetryCountdown(failure, setFailure);
  const attempt = useRef<{ signature: string; key: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (scope === "messages" && chosen.length === 0)) return;
    const messages: ReportMessageReference[] =
      scope === "messages"
        ? selection.candidates
            .filter((message) => chosen.includes(message.key))
            .map(({ kind, roomSlug, key }) => ({ kind, roomSlug, key }))
        : [];
    if (scope === "messages" && messages.length !== chosen.length) {
      setFailure({ ok: false, error: "message_not_found" });
      return;
    }
    const details = note.trim() || undefined;
    const signature = JSON.stringify({ reason, details, messages });
    if (attempt.current?.signature !== signature)
      attempt.current = { signature, key: crypto.randomUUID() };
    const key = attempt.current.key;
    setBusy(true);
    setFailure(undefined);
    try {
      const blocked = await request({
        action: "block",
        target: selection.target,
      });
      if (blocked.kind !== "ok") throw new Error("unavailable");
      setBlockApplied(true);
      onChanged();
      if (messages.length) {
        const result = await reportMessages(
          selection.roomSlug,
          messages.map((message) => message.key),
          reason,
          details,
          key,
        );
        if (!result.ok) {
          setFailure(result);
          return;
        }
      }
      const result = await request({
        action: "report-person",
        target: selection.target,
        key,
        reason,
        ...(details ? { note: details } : {}),
        ...(messages.length ? { messages } : {}),
      });
      if (result.kind !== "ok") throw new Error("unavailable");
      onChanged();
      onClose();
    } catch (error) {
      setFailure({
        ok: false,
        error: error instanceof Error ? error.message : "unavailable",
      });
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    if (!confirmWithdraw) {
      setConfirmWithdraw(true);
      return;
    }
    setBusy(true);
    setFailure(undefined);
    try {
      const result = await request({
        action: "withdraw-person-report",
        target: selection.target,
        roomSlugs: [selection.roomSlug],
      });
      if (result.kind !== "ok") throw new Error("unavailable");
      onChanged();
      onClose();
    } catch (error) {
      setFailure({
        ok: false,
        error: error instanceof Error ? error.message : "unavailable",
      });
    } finally {
      setBusy(false);
    }
  }

  const available = selection.candidates.filter(
    (message) => !reported.has(reportReferenceKey(message)),
  );
  const close = () => {
    if (!busy) onClose();
  };
  return (
    <DialogFrame
      open
      onClose={close}
      panelClassName="grid w-dialog-profile gap-4 text-left"
    >
      <DialogClose disabled={busy} />
      <DialogTitle className="pr-11 text-dialog-title">
        {t("reportAbout", { name: selection.name })}
      </DialogTitle>
      {reports.map((report, index) => (
        <section
          key={`${report.reportedAt}:${index}`}
          className="space-y-2 text-body"
        >
          <p>
            {t("members.reportReason", {
              ns: "media",
              reason: t(`report.reasons.${report.reason}`, { ns: "media" }),
            })}
          </p>
          <p className="text-label text-text-muted">
            {t("report.reportedAt", {
              ns: "media",
              date: new Date(report.reportedAt).toLocaleString(),
            })}
          </p>
          {!report.messages?.length && (
            <p>{t("report.wholePerson", { ns: "media" })}</p>
          )}
          {(report.messages ?? []).map((message) => (
            <blockquote
              key={reportReferenceKey(message)}
              className="whitespace-pre-wrap wrap-anywhere"
            >
              {message.text ?? t("report.evidenceUnavailable", { ns: "media" })}
            </blockquote>
          ))}
          {report.note && (
            <p className="whitespace-pre-wrap wrap-anywhere">{report.note}</p>
          )}
        </section>
      ))}
      {adding ? (
        <form className="grid gap-4" onSubmit={(event) => void submit(event)}>
          <p className="text-body text-text-muted">
            {t("reportingBlocks", { name: selection.name })}
          </p>
          <fieldset className="grid gap-2">
            <legend>{t("report.scope", { ns: "media" })}</legend>
            {!reports.length && (
              <label>
                <input
                  type="radio"
                  name="report-scope"
                  checked={scope === "person"}
                  disabled={busy}
                  onChange={() => setScope("person")}
                />
                {t("report.wholePerson", { ns: "media" })}
              </label>
            )}
            {selection.candidates.length > 0 && (
              <label>
                <input
                  type="radio"
                  name="report-scope"
                  checked={scope === "messages"}
                  disabled={busy}
                  onChange={() => setScope("messages")}
                />
                {t("report.selectedMessages", { ns: "media" })}
              </label>
            )}
          </fieldset>
          {scope === "messages" && (
            <fieldset>
              <legend>
                {t("report.chooseMessages", {
                  ns: "media",
                  count: REPORT_MESSAGE_LIMIT,
                })}
              </legend>
              <ScrollArea className="max-h-52 overflow-y-auto">
                {selection.candidates.map((message) => {
                  const alreadyReported = reported.has(
                    reportReferenceKey(message),
                  );
                  const checked = chosen.includes(message.key);
                  return (
                    <label
                      key={message.key}
                      className="flex items-start gap-2 py-2 text-body"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={
                          busy ||
                          alreadyReported ||
                          (!checked && chosen.length >= REPORT_MESSAGE_LIMIT)
                        }
                        onChange={(event) =>
                          setChosen((current) =>
                            event.target.checked
                              ? [...current, message.key]
                              : current.filter((key) => key !== message.key),
                          )
                        }
                      />
                      <span className="whitespace-pre-wrap wrap-anywhere">
                        {message.text ??
                          t("report.evidenceUnavailable", { ns: "media" })}
                        {alreadyReported &&
                          ` (${t("peopleFilter.reported", { ns: "media" })})`}
                      </span>
                    </label>
                  );
                })}
              </ScrollArea>
            </fieldset>
          )}
          <label className="grid gap-2">
            {t("report.reasonLabel", { ns: "media" })}
            <select
              className="rounded-option border border-solid border-border-default bg-surface-base px-3 py-2 text-body text-text-primary"
              value={reason}
              disabled={busy}
              onChange={(event) => {
                const next = REPORT_REASONS.find(
                  (value) => value === event.target.value,
                );
                if (next) setReason(next);
              }}
            >
              {REPORT_REASONS.map((value) => (
                <option key={value} value={value}>
                  {t(`report.reasons.${value}`, { ns: "media" })}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2">
            {t("report.noteLabel", { ns: "media" })}
            <textarea
              className="rounded-option border border-solid border-border-default bg-surface-base px-3 py-2 text-body text-text-primary"
              value={note}
              maxLength={REPORT_NOTE_LIMIT}
              rows={3}
              disabled={busy}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
          <p className="text-label text-text-muted">
            {t("report.personDisclosure", { ns: "media" })}
          </p>
          {blockApplied && failure && (
            <p role="status">{t("liveReportBlockRemains")}</p>
          )}
          {failure && <ReportError failure={failure} />}
          <button
            type="submit"
            disabled={busy || (scope === "messages" && !chosen.length)}
            className="rounded-lg border-0 bg-dialog-action px-section-inset py-2 text-white disabled:opacity-50"
          >
            {t("reportAndBlock")}
          </button>
        </form>
      ) : (
        <div className="grid gap-3">
          {available.length > 0 && (
            <button
              type="button"
              disabled={busy}
              className="rounded-lg border-0 bg-surface-tab px-section-inset py-2 text-text-tab hover:bg-surface-hover disabled:opacity-50"
              onClick={() => {
                setScope("messages");
                setAdding(true);
              }}
            >
              {t("report.addMessages", { ns: "media" })}
            </button>
          )}
          {confirmWithdraw && (
            <p>{t("peopleFilter.withdrawConfirmation", { ns: "media" })}</p>
          )}
          {failure && <ReportError failure={failure} />}
          <button
            type="button"
            disabled={busy}
            className="rounded-lg border-0 bg-dialog-action px-section-inset py-2 text-white disabled:opacity-50"
            onClick={() => void withdraw()}
          >
            {t(
              confirmWithdraw
                ? "peopleFilter.confirmWithdrawal"
                : "peopleFilter.withdrawReport",
              { ns: "media" },
            )}
          </button>
        </div>
      )}
    </DialogFrame>
  );
}

function ReportError({ failure }: { failure: ActionResult & { ok: false } }) {
  const { t } = useTranslation("media");
  const code =
    failure.error === "rate_limited" && failure.retryAfterSeconds
      ? "rate_limited_wait"
      : failure.error;
  return (
    <p role="alert" className="text-label text-dialog-error">
      {t(`errors.${code}`, {
        seconds: failure.retryAfterSeconds,
        defaultValue: t("errors.unavailable"),
      })}
    </p>
  );
}

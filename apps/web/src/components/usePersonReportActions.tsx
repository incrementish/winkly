import { Flag } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { MemberProfile } from "../../../../shared/memberProtocol.mjs";
import type { MemberRequest } from "../memberApi";
import { ActionMenuItem } from "./ui/ActionMenu/ActionMenu";
import { Button } from "./ui/Button/Button";
import { ErrorAlert } from "./ui/ErrorAlert/ErrorAlert";
import { Modal } from "./ui/Modal/Modal";
import {
  PersonReportDialog,
  normalizePersonReports,
  type PersonReport,
  type ReportCandidate,
} from "./moderation/PersonReportDialog/PersonReportDialog";
import { usePagedList } from "./useSidebarPeople";

export function usePersonReportActions(
  request: MemberRequest,
  profile: MemberProfile | null,
  revision: number,
  simulated: boolean,
  onChanged: (
    profile?: MemberProfile,
    messageReport?: boolean,
  ) => Promise<unknown>,
  options?: {
    candidates?: ReportCandidate[];
    legacyReports?: PersonReport[];
    enabled?: boolean;
  },
) {
  const { t } = useTranslation();
  const [version, setVersion] = useState(0);
  const [selection, setSelection] = useState<{
    profile: MemberProfile;
    message?: ReportCandidate;
  } | null>(null);
  const list = usePagedList(
    profile || selection || options?.enabled ? request : undefined,
    "person-reports",
    `${revision}:${version}`,
  );
  const allReports = normalizePersonReports([
    ...list.values,
    ...(options?.legacyReports ?? []),
  ]);
  const reportsFor = (target: string) =>
    allReports.filter((report) => report.target === target);
  const reports = profile ? reportsFor(profile.id) : [];
  const openReport = (person: MemberProfile, message?: ReportCandidate) =>
    setSelection({ profile: person, message });
  const ready = !list.loading && !list.error;
  const itemFor = (person: MemberProfile, message?: ReportCandidate) =>
    ready && (
      <ActionMenuItem onClick={() => openReport(person, message)}>
        <Flag
          aria-hidden="true"
          size={18}
          fill={reportsFor(person.id).length ? "currentColor" : "none"}
        />
        {reportsFor(person.id).length
          ? t("report.view")
          : t("person.reportPerson")}
      </ActionMenuItem>
    );
  return {
    reported: reports.length > 0,
    reportedFor: (target: string) => reportsFor(target).length > 0,
    messageReported: (key: string) =>
      reports.some((report) =>
        report.messages?.some(
          (message) => message.kind === "private" && message.key === key,
        ),
      ),
    openDetails: () => {
      if (profile) openReport(profile);
    },
    openReport,
    ready,
    item: profile ? itemFor(profile) : null,
    itemFor,
    dialogs: !selection ? (
      list.error && (
        <div>
          <ErrorAlert code={list.error} />
          <Button variant="link" onClick={list.retry}>
            {t("peopleFilter.retry.reports")}
          </Button>
        </div>
      )
    ) : ready ? (
      <PersonReportDialog
        name={selection.profile.nickname}
        reports={reportsFor(selection.profile.id)}
        candidates={[
          ...(profile?.id === selection.profile.id
            ? (options?.candidates ?? [])
            : []),
          ...(selection.message ? [selection.message] : []),
        ]}
        selected={selection.message}
        simulated={simulated}
        onClose={() => setSelection(null)}
        onSubmit={async (reason, note, messages, key) => {
          try {
            const result = await request({
              action: "report-person",
              target: selection.profile.id,
              key,
              reason,
              ...(note ? { note } : {}),
              ...(messages.length ? { messages } : {}),
            });
            if (result.kind !== "ok") throw new Error("unavailable");
            setVersion((value) => value + 1);
            await onChanged(selection.profile, messages.length > 0);
            setSelection(null);
            return { ok: true };
          } catch (failure) {
            return {
              ok: false,
              error: failure instanceof Error ? failure.message : "unavailable",
            };
          }
        }}
        onWithdraw={async () => {
          const result = await request({
            action: "withdraw-person-report",
            target: selection.profile.id,
          });
          if (result.kind !== "ok") throw new Error("unavailable");
          setVersion((value) => value + 1);
          await onChanged();
        }}
      />
    ) : (
      <Modal
        open
        closable
        title={t("report.personTitle", { name: selection.profile.nickname })}
        onClose={() => setSelection(null)}
      >
        <ErrorAlert code={list.error} />
        {list.error && (
          <Button variant="link" onClick={list.retry}>
            {t("peopleFilter.retry.reports")}
          </Button>
        )}
      </Modal>
    ),
  };
}

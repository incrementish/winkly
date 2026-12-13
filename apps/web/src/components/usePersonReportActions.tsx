import { Flag } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { MemberProfile } from "../../../../shared/memberProtocol.mjs";
import type { MemberRequest } from "../memberApi";
import { ActionMenuItem } from "./ActionMenu";
import { Button } from "./Button";
import { ErrorAlert } from "./ErrorAlert";
import { Modal } from "./Modal";
import { ReportDialog } from "./ReportDialog";
import { usePagedList } from "./useSidebarPeople";

export function usePersonReportActions(
  request: MemberRequest,
  profile: MemberProfile | null,
  revision: number,
  simulated: boolean,
  onChanged: () => Promise<unknown>,
) {
  const { t } = useTranslation();
  const [version, setVersion] = useState(0);
  const list = usePagedList(
    profile ? request : undefined,
    "person-reports",
    `${revision}:${version}`,
  );
  const reports = list.values.filter((report) => report.target === profile?.id);
  const [reportKey, setReportKey] = useState<string | null>(null);
  const [details, setDetails] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = async () => {
    setVersion((value) => value + 1);
    await onChanged();
  };
  return {
    reported: reports.length > 0,
    ready: !list.loading && !list.error,
    item: profile && !list.loading && !list.error && (
      <ActionMenuItem
        onClick={() => {
          if (reports.length) {
            setDetails(true);
            setConfirm(false);
            setError(null);
          } else setReportKey(crypto.randomUUID());
        }}
      >
        <Flag aria-hidden="true" className="size-4" />
        {t(
          reports.length
            ? "peopleFilter.reported"
            : "peopleFilter.reportPerson",
        )}
      </ActionMenuItem>
    ),
    dialogs: profile && (
      <>
        {list.error && (
          <div>
            <ErrorAlert code={list.error} />
            <Button variant="link" onClick={list.retry}>
              {t("peopleFilter.retry.reports")}
            </Button>
          </div>
        )}
        {reportKey && (
          <ReportDialog
            open
            title={t("peopleFilter.reportPerson")}
            intro={t("peopleFilter.reportIntro", { name: profile.nickname })}
            disclosure={t(
              simulated
                ? "admin.members.disclosure"
                : "peopleFilter.reportDisclosure",
            )}
            includeEvidence={false}
            submitLabel={t("members.reportAndBlock")}
            onCancel={() => setReportKey(null)}
            onSubmit={async (reason, note) => {
              try {
                const result = await request({
                  action: "report-person",
                  target: profile.id,
                  key: reportKey,
                  reason,
                  ...(note ? { note } : {}),
                });
                if (result.kind !== "ok") throw new Error("unavailable");
                await changed();
                setReportKey(null);
                return { ok: true };
              } catch (failure) {
                return {
                  ok: false,
                  error:
                    failure instanceof Error ? failure.message : "unavailable",
                };
              }
            }}
          />
        )}
        {details && (
          <Modal
            open
            closable
            onClose={() => setDetails(false)}
            title={t("peopleFilter.reportDetails", { name: profile.nickname })}
          >
            <div className="space-y-4">
              {!reports.length && <p>{t("peopleFilter.reportsExpired")}</p>}
              {reports.map((report, index) => (
                <section
                  key={`${report.reportedAt}:${index}`}
                  className="space-y-1 text-sm"
                >
                  <p>
                    {t("members.reportReason", {
                      reason: t(`report.reasons.${report.reason}`),
                    })}
                  </p>
                  {report.note && (
                    <p className="whitespace-pre-wrap wrap-anywhere">
                      {report.note}
                    </p>
                  )}
                  <p>{new Date(report.reportedAt).toLocaleString()}</p>
                </section>
              ))}
              <ErrorAlert code={error} />
              {confirm && <p>{t("peopleFilter.withdrawConfirmation")}</p>}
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
                    const result = await request({
                      action: "withdraw-person-report",
                      target: profile.id,
                    });
                    if (result.kind !== "ok") throw new Error("unavailable");
                    await changed();
                    setDetails(false);
                  } catch (failure) {
                    setError(
                      failure instanceof Error
                        ? failure.message
                        : "unavailable",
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
            </div>
          </Modal>
        )}
      </>
    ),
  };
}

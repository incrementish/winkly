import {
  Ban,
  Bell,
  BellOff,
  Flag,
  MessageSquare,
  Star,
  UserCheck,
  X,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { isStatus, type Partner } from "../chat/direct";
import type { ActionResult, DirectApi, Member } from "../chat/useChat";
import type { MemberCommand } from "../../../../shared/memberProtocol.mjs";
import { createIdentityDirectory } from "../identity";
import type { MemberRequest } from "../memberApi";
import { ActionMenu, ActionMenuItem } from "./ActionMenu";
import { Button } from "./Button";
import { PersonListRow } from "./DirectLists";
import { ErrorAlert } from "./ErrorAlert";
import { IdentityProvider } from "./Identity";
import { Modal } from "./Modal";
import { useMemberFeatures } from "./MemberFeatures";
import { PeopleFilterChips, usePeopleFilter } from "./PeopleFilter";
import { SearchBox } from "./SearchBox";
import { ReportDialog } from "./ReportDialog";
import { sidebarPeople } from "./sidebarPeople";
import type { SidebarPerson } from "./sidebarPeople";
import { useSidebarPeople } from "./useSidebarPeople";

type Selection = "all" | "room" | "chats" | "favorites" | "blocked";
type Section =
  | "people"
  | "requests"
  | "waiting"
  | "accepted"
  | "otherChats"
  | "favorites"
  | "blocked";

const sectionOrder: Record<Section, number> = {
  people: 0,
  requests: 1,
  waiting: 2,
  accepted: 3,
  otherChats: 4,
  favorites: 5,
  blocked: 6,
};
const sectionLabels = {
  requests: "peopleFilter.requests",
  waiting: "peopleFilter.sentRequests",
  accepted: "peopleFilter.acceptedChats",
  otherChats: "peopleFilter.otherChats",
  favorites: "peopleFilter.favorites",
  blocked: "peopleFilter.blocked",
} as const;

export function RoomPanel({
  roomSlug,
  members,
  maxMembers,
  selfGuestId,
  threads,
  onOpen,
  onSetMuted,
  blockedIds,
  blockedPeople,
  blockedByIds,
  onSetBlocked,
  onOpenFavorite,
  onRemoveChat,
  onReportPerson,
  staffReportRequest,
}: {
  roomSlug?: string;
  members: Member[];
  maxMembers?: number | null;
  selfGuestId: string;
  threads: DirectApi["threads"];
  onOpen: (partner: Partner) => void;
  onSetMuted: (guestId: string, muted: boolean) => void;
  blockedIds: string[];
  blockedPeople?: Partner[];
  blockedByIds: string[];
  onSetBlocked: (
    guestId: string,
    blocked: boolean,
  ) => Promise<ActionResult> | void;
  onOpenFavorite: (target: string) => void;
  onRemoveChat?: (target: string) => void;
  onReportPerson?: (
    command: Extract<MemberCommand, { action: "report-person" }>,
  ) => Promise<void>;
  staffReportRequest?: MemberRequest;
}) {
  const { t } = useTranslation();
  const features = useMemberFeatures();
  const [staffReportRevision, setStaffReportRevision] = useState(0);
  const hasRealReportTarget = [
    ...members,
    ...threads,
    ...(blockedPeople ?? []),
  ].some(
    (person) =>
      person.guestId !== selfGuestId &&
      person.role !== "moderator" &&
      /^(m-[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(
        person.guestId,
      ) &&
      !features?.simulation?.isMember(person.guestId),
  );
  const lists = useSidebarPeople(
    features?.request,
    features?.simulationFavoritesOnly ?? false,
    features?.revision ?? 0,
    features?.chatsRevision ?? 0,
    features?.favoritesRevision ?? 0,
    !features?.simulation || hasRealReportTarget
      ? staffReportRequest
      : undefined,
    staffReportRevision,
  );
  const [selection, setSelection] = useState<Selection>("all");
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<{
    person: Partner;
    target: string;
    key: string;
    memberAction: boolean;
    socketBlocked: boolean;
  } | null>(null);
  const [reportDetails, setReportDetails] = useState<Partner | null>(null);
  const [confirmWithdrawal, setConfirmWithdrawal] = useState(false);
  const [withdrawalBusy, setWithdrawalBusy] = useState(false);
  const [withdrawalError, setWithdrawalError] = useState<string | null>(null);
  const reports = [...lists.reports.values, ...lists.staffReports.values];
  const reportLookupReady =
    !lists.reports.loading &&
    !lists.staffReports.loading &&
    !lists.reports.error &&
    !lists.staffReports.error;
  const reportsFor = (person: Partner) =>
    reports.filter(
      (item) =>
        (features?.simulation?.personFor(item.target)?.guestId ??
          item.target) === person.guestId,
    );
  const rows = sidebarPeople({
    members,
    threads,
    chats: lists.chats.values,
    favorites: lists.favorites.values,
    blocked: lists.blocked.values,
    reports,
    blockedPeople,
    simulationPerson: features?.simulation?.personFor,
  });
  const matching = rows.filter((row) => {
    switch (selection) {
      case "room":
        return row.inRoom;
      case "chats":
        return !!row.chat || !!row.thread;
      case "favorites":
        return row.favorite;
      case "blocked":
        return (
          row.blocked ||
          blockedIds.includes(row.person.guestId) ||
          reportsFor(row.person).length > 0
        );
      default:
        return true;
    }
  });
  const filter = usePeopleFilter(
    matching.map((row) => row.person),
    roomSlug ? `people:${roomSlug}` : undefined,
  );
  const shown = new Set(filter.shown.map((person) => person.guestId));
  const visible = matching.filter((row) => shown.has(row.person.guestId));
  const sectionFor = (row: SidebarPerson): Section =>
    row.blocked ||
    blockedIds.includes(row.person.guestId) ||
    reportsFor(row.person).length > 0
      ? "blocked"
      : row.chat?.profile.contact === "incoming"
        ? "requests"
        : row.chat?.profile.pendingIntroduction != null
          ? "waiting"
          : row.chat?.profile.contact === "accepted"
            ? "accepted"
            : row.chat || row.thread
              ? "otherChats"
              : row.favorite
                ? "favorites"
                : "people";
  visible.sort((a, b) => {
    const section = sectionOrder[sectionFor(a)] - sectionOrder[sectionFor(b)];
    if (section || selection !== "chats") return section;
    const activity = (row: typeof a) =>
      [
        row.chat?.activityAt ?? "",
        row.thread?.entries
          .slice()
          .reverse()
          .find((entry) => !isStatus(entry))?.sentAt ?? "",
      ]
        .sort()
        .at(-1) ?? "";
    return activity(b).localeCompare(activity(a));
  });
  const names = createIdentityDirectory(
    rows.map((row) => ({
      ...row.person,
      ...(row.inRoom
        ? { present: true }
        : row.thread
          ? { present: row.thread.present }
          : {}),
    })),
  );
  const count = members.filter((member) => member.role !== "moderator").length;
  const act = async (
    action: "favorite" | "unfavorite" | "block" | "unblock" | "hide-chat",
    target: string,
  ) => {
    if (!features) throw new Error("unavailable");
    const result = await features.request({ action, target });
    if (result.kind !== "ok") throw new Error("unavailable");
    if (action === "favorite" || action === "unfavorite")
      features.refreshFavorites();
  };
  const run = (action: () => Promise<void>) => {
    setError(null);
    void action().catch((failure: unknown) =>
      setError(failure instanceof Error ? failure.message : "unavailable"),
    );
  };

  return (
    <div className="people-panel">
      <div className="people-panel-header flex flex-col gap-3">
        <SearchBox
          value={filter.query}
          onChange={filter.setQuery}
          label={t("dm.search")}
        />
        <h3 className="px-2 text-sm font-semibold text-neutral-300">
          {typeof maxMembers === "number"
            ? t("room.membersOfMax", { count, max: maxMembers })
            : t("room.members", { count })}
        </h3>
        <div
          role="group"
          aria-label={t("peopleFilter.categories")}
          className="flex flex-wrap gap-1"
        >
          {(["all", "room", "chats", "favorites", "blocked"] as const).map(
            (value) => (
              <button
                key={value}
                type="button"
                aria-pressed={selection === value}
                onClick={() => setSelection(value)}
                className={`rounded-md border px-2 py-1 text-xs ${
                  selection === value
                    ? "border-indigo-400 bg-indigo-500/30 text-white"
                    : "border-neutral-700 text-neutral-300 hover:bg-neutral-800"
                }`}
              >
                {t(`peopleFilter.${value}`)}
              </button>
            ),
          )}
        </div>
        <PeopleFilterChips filter={filter} label={t("dm.filter")} compact />
      </div>
      <div className="people-panel-list">
        <ErrorAlert code={error} />
        {(
          ["chats", "favorites", "blocked", "reports", "staffReports"] as const
        ).map(
          (key) =>
            lists[key].error && (
              <div key={key}>
                <ErrorAlert code={lists[key].error} />
                <button
                  type="button"
                  className="text-sm underline"
                  onClick={lists[key].retry}
                >
                  {t(
                    `peopleFilter.retry.${key === "staffReports" ? "reports" : key}`,
                  )}
                </button>
              </div>
            ),
        )}
        {!visible.length &&
          !lists.chats.loading &&
          !lists.favorites.loading &&
          !lists.blocked.loading &&
          !lists.reports.loading &&
          !lists.staffReports.loading && (
            <p className="text-sm text-neutral-500">{t("dm.noMatches")}</p>
          )}
        <IdentityProvider value={names}>
          <ul aria-label={t("peopleFilter.list")} className="space-y-1 text-sm">
            {visible.map((row, index) => {
              const { person, thread, chat, profile } = row;
              const previous = visible[index - 1];
              const section = sectionFor(row);
              const startsSection =
                section !== "people" &&
                (!previous || sectionFor(previous) !== section);
              const own = person.guestId === selfGuestId;
              const socketBlocked = blockedIds.includes(person.guestId);
              const personReports = reportsFor(person);
              const blocked =
                row.blocked || socketBlocked || personReports.length > 0;
              const blockedBy =
                thread?.blockedBy || blockedByIds.includes(person.guestId);
              const target = profile?.id ?? person.guestId;
              const memberAction =
                !!features &&
                (Boolean(profile) || features.canOpenProfile(person.guestId));
              const favoritable =
                person.role === "member" && memberAction && !own;
              const name = names.label(person);
              const status =
                section === "blocked" && chat?.profile.contact === "incoming"
                  ? t("dm.request")
                  : section === "blocked" &&
                      chat?.profile.pendingIntroduction != null
                    ? t("dm.waiting")
                    : null;
              const details = [
                !row.inRoom ? t("peopleFilter.outsideRoom") : null,
                status,
              ]
                .filter(Boolean)
                .join(" · ");
              const canReport =
                person.role !== "moderator" &&
                (memberAction || !!onReportPerson);
              const hasMenu =
                favoritable ||
                person.role !== "moderator" ||
                !!thread ||
                !!chat;
              return (
                <li
                  key={person.guestId}
                  className={startsSection && previous ? "pt-4" : undefined}
                >
                  {startsSection && (
                    <h4 className="px-2 pb-1 text-xs font-semibold text-neutral-400">
                      {section === "favorites" &&
                      features?.simulationFavoritesOnly
                        ? t("admin.members.title", {
                            title: t("peopleFilter.favorites"),
                          })
                        : t(sectionLabels[section])}
                    </h4>
                  )}
                  <PersonListRow
                    person={person}
                    self={own}
                    blocked={blocked}
                    blockedBy={blockedBy}
                    unread={thread?.unread}
                    actions={
                      !own && (
                        <>
                          <button
                            type="button"
                            data-testid="person-message"
                            disabled={
                              !thread &&
                              (blocked ||
                                blockedBy ||
                                (!row.inRoom && !memberAction))
                            }
                            onClick={() =>
                              chat || (!row.inRoom && memberAction)
                                ? onOpenFavorite(target)
                                : onOpen(person)
                            }
                            aria-label={t("person.message", { name })}
                            title={t("person.message", { name })}
                            className="grid size-9 shrink-0 place-items-center rounded text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100 disabled:opacity-40"
                          >
                            <MessageSquare
                              aria-hidden="true"
                              className="size-4"
                            />
                          </button>
                          {hasMenu && (
                            <ActionMenu label={t("person.actions", { name })}>
                              {favoritable && (
                                <ActionMenuItem
                                  onClick={() =>
                                    run(() =>
                                      act(
                                        row.favorite
                                          ? "unfavorite"
                                          : "favorite",
                                        target,
                                      ),
                                    )
                                  }
                                >
                                  <Star aria-hidden="true" className="size-4" />
                                  {t(
                                    row.favorite
                                      ? "members.removeFavorite"
                                      : "members.addFavorite",
                                  )}
                                </ActionMenuItem>
                              )}
                              {thread && (
                                <ActionMenuItem
                                  onClick={() =>
                                    onSetMuted(person.guestId, !thread.muted)
                                  }
                                >
                                  {thread.muted ? (
                                    <Bell
                                      aria-hidden="true"
                                      className="size-4"
                                    />
                                  ) : (
                                    <BellOff
                                      aria-hidden="true"
                                      className="size-4"
                                    />
                                  )}
                                  {t(
                                    thread.muted
                                      ? "dm.unmuteAction"
                                      : "dm.muteAction",
                                  )}
                                </ActionMenuItem>
                              )}
                              {person.role !== "moderator" &&
                                reportLookupReady &&
                                personReports.length === 0 && (
                                  <ActionMenuItem
                                    onClick={() =>
                                      run(async () => {
                                        if (
                                          row.blocked ||
                                          (memberAction && !socketBlocked)
                                        )
                                          await act(
                                            blocked ? "unblock" : "block",
                                            target,
                                          );
                                        if (socketBlocked || !memberAction) {
                                          const result = await onSetBlocked(
                                            person.guestId,
                                            !blocked,
                                          );
                                          if (result && !result.ok)
                                            throw new Error(result.error);
                                        }
                                      })
                                    }
                                  >
                                    {blocked ? (
                                      <UserCheck
                                        aria-hidden="true"
                                        className="size-4"
                                      />
                                    ) : (
                                      <Ban
                                        aria-hidden="true"
                                        className="size-4"
                                      />
                                    )}
                                    {t(
                                      blocked
                                        ? "dm.unblockAction"
                                        : "dm.blockAction",
                                    )}
                                  </ActionMenuItem>
                                )}
                              {canReport &&
                                reportLookupReady &&
                                personReports.length === 0 && (
                                  <ActionMenuItem
                                    onClick={() => {
                                      setReport({
                                        person,
                                        target,
                                        key: crypto.randomUUID(),
                                        memberAction,
                                        socketBlocked,
                                      });
                                    }}
                                  >
                                    <Flag
                                      aria-hidden="true"
                                      className="size-4"
                                    />
                                    {t("peopleFilter.reportPerson")}
                                  </ActionMenuItem>
                                )}
                              {personReports.length > 0 && (
                                <ActionMenuItem
                                  onClick={() => {
                                    setConfirmWithdrawal(false);
                                    setWithdrawalError(null);
                                    setReportDetails(person);
                                  }}
                                >
                                  <Flag aria-hidden="true" className="size-4" />
                                  {t("peopleFilter.reported")}
                                </ActionMenuItem>
                              )}
                              {(chat || (thread && onRemoveChat)) && (
                                <ActionMenuItem
                                  onClick={() =>
                                    run(async () => {
                                      if (chat)
                                        await act("hide-chat", chat.profile.id);
                                      if (thread)
                                        onRemoveChat?.(person.guestId);
                                    })
                                  }
                                >
                                  <X aria-hidden="true" className="size-4" />
                                  {t("dm.removeFromList")}
                                </ActionMenuItem>
                              )}
                            </ActionMenu>
                          )}
                        </>
                      )
                    }
                  />
                  {details && (
                    <p className="pl-2 text-xs text-neutral-400">{details}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </IdentityProvider>
      </div>
      {report && (
        <ReportDialog
          open
          title={t("peopleFilter.reportPerson")}
          intro={t("peopleFilter.reportIntro", {
            name: report.person.nickname,
          })}
          disclosure={t(
            report.memberAction && features?.simulation
              ? "admin.members.disclosure"
              : "peopleFilter.reportDisclosure",
          )}
          includeEvidence={false}
          submitLabel={t("members.reportAndBlock")}
          onCancel={() => setReport(null)}
          onSubmit={async (reason, note) => {
            try {
              const command = {
                action: "report-person" as const,
                target: report.target,
                key: report.key,
                reason,
                ...(note ? { note } : {}),
              };
              if (report.memberAction && features) {
                const result = await features.request(command);
                if (result.kind !== "ok") throw new Error("unavailable");
              } else {
                if (!onReportPerson) throw new Error("unavailable");
                await onReportPerson(command);
                if (!report.socketBlocked) {
                  const result = await onSetBlocked(
                    report.person.guestId,
                    true,
                  );
                  if (result && !result.ok) throw new Error(result.error);
                }
              }
              setStaffReportRevision((value) => value + 1);
              setReport(null);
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
      {reportDetails && (
        <Modal
          open
          closable
          onClose={() => setReportDetails(null)}
          title={t("peopleFilter.reportDetails", {
            name: reportDetails.nickname,
          })}
        >
          <div className="space-y-4">
            {reportsFor(reportDetails).length === 0 && (
              <p className="text-sm text-neutral-400">
                {t("peopleFilter.reportsExpired")}
              </p>
            )}
            {reportsFor(reportDetails).map((item, index) => (
              <section
                key={`${item.target}:${item.reportedAt}:${index}`}
                className="space-y-1 text-sm text-neutral-300"
              >
                <p>
                  {t("members.reportReason", {
                    reason: t(`report.reasons.${item.reason}`),
                  })}
                </p>
                {item.note && (
                  <p className="whitespace-pre-wrap wrap-anywhere">
                    {item.note}
                  </p>
                )}
                <p className="text-xs text-neutral-400">
                  {new Date(item.reportedAt).toLocaleString()}
                </p>
              </section>
            ))}
            <ErrorAlert code={withdrawalError} />
            {confirmWithdrawal && (
              <p className="text-sm text-neutral-300">
                {t("peopleFilter.withdrawConfirmation")}
              </p>
            )}
            <Button
              loading={withdrawalBusy}
              onClick={async () => {
                if (!confirmWithdrawal) {
                  setConfirmWithdrawal(true);
                  return;
                }
                setWithdrawalBusy(true);
                setWithdrawalError(null);
                try {
                  const target =
                    reportsFor(reportDetails)[0]?.target ??
                    features?.simulation?.targetFor(reportDetails.guestId) ??
                    reportDetails.guestId;
                  const request =
                    features &&
                    (!features.simulation ||
                      features.simulation.isMember(reportDetails.guestId))
                      ? features.request
                      : staffReportRequest;
                  if (!request) throw new Error("unavailable");
                  const result = await request({
                    action: "withdraw-person-report",
                    target,
                  });
                  if (result.kind !== "ok") throw new Error("unavailable");
                  if (blockedIds.includes(reportDetails.guestId)) {
                    const unblocked = await onSetBlocked(
                      reportDetails.guestId,
                      false,
                    );
                    if (unblocked && !unblocked.ok)
                      throw new Error(unblocked.error);
                  }
                  setStaffReportRevision((value) => value + 1);
                  setReportDetails(null);
                } catch (failure) {
                  setWithdrawalError(
                    failure instanceof Error ? failure.message : "unavailable",
                  );
                } finally {
                  setWithdrawalBusy(false);
                }
              }}
            >
              {t(
                confirmWithdrawal
                  ? "peopleFilter.confirmWithdrawal"
                  : "peopleFilter.withdrawReport",
              )}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

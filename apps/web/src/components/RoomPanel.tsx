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
import { ActionMenu, ActionMenuItem } from "./ActionMenu";
import { PersonListRow } from "./DirectLists";
import { ErrorAlert } from "./ErrorAlert";
import { IdentityProvider } from "./Identity";
import { useMemberFeatures } from "./MemberFeatures";
import { PeopleFilterChips, usePeopleFilter } from "./PeopleFilter";
import { SearchBox } from "./SearchBox";
import { ReportDialog } from "./ReportDialog";
import { sidebarPeople } from "./sidebarPeople";
import { useSidebarPeople } from "./useSidebarPeople";

type Selection = "all" | "room" | "chats" | "favorites" | "blocked";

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
}) {
  const { t } = useTranslation();
  const features = useMemberFeatures();
  const lists = useSidebarPeople(
    features?.request,
    features?.simulationFavoritesOnly ?? false,
    features?.revision ?? 0,
    features?.chatsRevision ?? 0,
    features?.favoritesRevision ?? 0,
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
  const [reported, setReported] = useState<string | null>(null);
  const rows = sidebarPeople({
    members,
    threads,
    chats: lists.chats.values,
    favorites: lists.favorites.values,
    blocked: lists.blocked.values,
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
        return row.blocked || blockedIds.includes(row.person.guestId);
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
  if (selection === "chats")
    visible.sort((a, b) => {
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
    <div className="flex h-full min-h-0 flex-col gap-3">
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
      <div className="panel-list">
        <ErrorAlert code={error} />
        {reported && (
          <p role="status" className="text-sm text-green-400">
            {t("members.reportedAndBlocked", { name: reported })}
          </p>
        )}
        {(["chats", "favorites", "blocked"] as const).map(
          (key) =>
            lists[key].error && (
              <div key={key}>
                <ErrorAlert code={lists[key].error} />
                <button
                  type="button"
                  className="text-sm underline"
                  onClick={lists[key].retry}
                >
                  {t(`peopleFilter.retry.${key}`)}
                </button>
              </div>
            ),
        )}
        {!visible.length &&
          !lists.chats.loading &&
          !lists.favorites.loading &&
          !lists.blocked.loading && (
            <p className="text-sm text-neutral-500">{t("dm.noMatches")}</p>
          )}
        <IdentityProvider value={names}>
          <ul aria-label={t("peopleFilter.list")} className="space-y-1 text-sm">
            {visible.map((row) => {
              const { person, thread, chat, profile } = row;
              const own = person.guestId === selfGuestId;
              const socketBlocked = blockedIds.includes(person.guestId);
              const blocked = row.blocked || socketBlocked;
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
                chat?.profile.contact === "incoming"
                  ? t("dm.request")
                  : chat?.profile.pendingIntroduction !== null &&
                      chat?.profile.pendingIntroduction !== undefined
                    ? t("dm.waiting")
                    : null;
              const canReport =
                person.role !== "moderator" &&
                (memberAction || !!onReportPerson);
              const hasMenu =
                favoritable ||
                person.role !== "moderator" ||
                !!thread ||
                !!chat;
              return (
                <li key={person.guestId}>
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
                              {person.role !== "moderator" && (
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
                              {canReport && (
                                <ActionMenuItem
                                  onClick={() => {
                                    setReported(null);
                                    setReport({
                                      person,
                                      target,
                                      key: crypto.randomUUID(),
                                      memberAction,
                                      socketBlocked,
                                    });
                                  }}
                                >
                                  <Flag aria-hidden="true" className="size-4" />
                                  {t("peopleFilter.reportPerson")}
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
                  {(status || row.favorite || !row.inRoom) && (
                    <p className="pl-2 text-xs text-neutral-400">
                      {[
                        !row.inRoom ? t("peopleFilter.outsideRoom") : null,
                        status,
                        row.favorite
                          ? features?.simulationFavoritesOnly
                            ? t("admin.members.title", {
                                title: t("members.favorites"),
                              })
                            : t("members.favorites")
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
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
              setReported(report.person.nickname);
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
    </div>
  );
}

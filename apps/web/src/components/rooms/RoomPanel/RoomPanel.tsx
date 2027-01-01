import {
  Bell,
  Compass,
  Flag,
  ListMinus,
  MoreHorizontal,
  Transgender,
  UserRound,
  X,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { isStatus, type Partner } from "../../../chat/direct";
import type { ActionResult, DirectApi, Member } from "../../../chat/useChat";
import type { MemberCommand } from "../../../../../../shared/memberProtocol.mjs";
import { SIDEBAR_UNREAD_EXACT_LIMIT } from "../../../../../../shared/memberProtocol.mjs";
import { createIdentityDirectory } from "../../../identity";
import { isTestingRoom } from "../../../roomThemes";
import type { MemberRequest } from "../../../memberApi";
import { ActionMenu, ActionMenuItem } from "../../ui/ActionMenu/ActionMenu";
import {
  BlockPersonAction,
  FavoritePersonAction,
} from "../../people/PersonActions/PersonActions";
import { PersonListRow } from "../../chat/DirectLists/DirectLists";
import { ErrorAlert } from "../../ui/ErrorAlert/ErrorAlert";
import { IdentityProvider } from "../../people/Identity/Identity";
import { ReportDetails } from "../../moderation/ReportDetails/ReportDetails";
import { useMemberFeatures } from "../../people/MemberFeatures/MemberFeatures";
import {
  PeopleFilterChips,
  usePeopleFilter,
} from "../../people/PeopleFilter/PeopleFilter";
import { ReportDialog } from "../../moderation/ReportDialog/ReportDialog";
import { sidebarPeople } from "../../sidebarPeople";
import type { SidebarPerson } from "../../sidebarPeople";
import { hasStaffReportTarget, useSidebarPeople } from "../../useSidebarPeople";
import { FilterTabs } from "../../../../components/chat/ChatFilters/ChatFilters";
import { SidebarContent } from "../../../../components/layout/SidebarContent/SidebarContent";
import { SidebarHeading } from "../../../../components/layout/SidebarHeading/SidebarHeading";
import { SearchField } from "../../../../components/ui/SearchField/SearchField";
import { IconButton } from "../../../../components/ui/IconButton/IconButton";
import { UnreadCountBadge } from "../../../../components/ui/UnreadCountBadge/UnreadCountBadge";
import { SidebarListItem } from "../../../../components/layout/SidebarListItem/SidebarListItem";
import {
  SidebarList,
  SidebarListEmpty,
} from "../../../../components/layout/SidebarList/SidebarList";
import { Avatar } from "../../../../components/people/Avatar/Avatar";
import { RelativeTimestamp } from "../../ui/Timestamp/Timestamp";
import { RoomActionMenu } from "../../../../components/chat/ChatActionMenu/ChatActionMenu";
import {
  FavoriteTag,
  MutedTag,
} from "../../../../components/people/PersonTags/PersonTags";
import {
  MemberFilters,
  allMemberCategories,
  type MemberCategory,
} from "../../../../components/people/MemberFilters/MemberFilters";

type Selection = "all" | "unread" | "room" | "chats" | "favorites" | "blocked";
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

export type SidebarRoom = {
  slug: string;
  name: string;
  theme: string;
  memberCount?: number;
  selected: boolean;
  favorite?: boolean;
  muted?: boolean;
  unread?: number;
  visitedAt: string;
  lastWroteAt?: string;
  lastActivityAt?: string;
  onOpen: (commit?: (update: () => void) => void) => void | Promise<void>;
  onRemove: () => void;
  onFavorite?: () => void;
  onToggleNotifications?: () => void;
  scenarioMessages?: string[];
};
type DisplayRoom = Omit<SidebarRoom, "visitedAt" | "onRemove"> & {
  visitedAt?: string;
  onRemove?: () => void;
};

export function RoomPanel({
  mode = "all",
  onClose,
  currentRoom,
  roomHistory,
  roomHistoryError = null,
  onBrowseRooms,
  roomsSelected = false,
  selectedPerson,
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
  peopleLists,
  onReportsChanged,
  onOpenReport,
}: {
  mode?: "all" | "members" | "chats";
  onClose?: () => void;
  currentRoom?: {
    name: string;
    theme: string;
    selected: boolean;
    lastWroteAt?: string;
    onOpen: () => void;
  };
  roomHistory?: SidebarRoom[];
  roomHistoryError?: string | null;
  onBrowseRooms?: () => void;
  roomsSelected?: boolean;
  selectedPerson?: string | null;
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
  peopleLists?: ReturnType<typeof useSidebarPeople>;
  onReportsChanged?: () => void;
  onOpenReport?: (person: Partner) => void;
}) {
  const { t, i18n } = useTranslation();
  const features = useMemberFeatures();
  const [staffReportRevision, setStaffReportRevision] = useState(0);
  const hasRealReportTarget = hasStaffReportTarget(
    [...members, ...threads, ...(blockedPeople ?? [])],
    selfGuestId,
    features?.simulation?.isMember,
  );
  const ownLists = useSidebarPeople(
    peopleLists ? undefined : features?.request,
    features?.simulationFavoritesOnly ?? false,
    features?.revision ?? 0,
    features?.chatsRevision ?? 0,
    features?.favoritesRevision ?? 0,
    !peopleLists && (!features?.simulation || hasRealReportTarget)
      ? staffReportRequest
      : undefined,
    staffReportRevision,
  );
  const lists = peopleLists ?? ownLists;
  const refreshReports = () => {
    setStaffReportRevision((value) => value + 1);
    onReportsChanged?.();
  };
  const [selection, setSelection] = useState<Selection>("all");
  const [focusedRow, setFocusedRow] = useState<string | null>(null);
  const [memberCategories, setMemberCategories] =
    useState<MemberCategory[]>(allMemberCategories);
  const [memberAgeRange, setMemberAgeRange] = useState<[number, number]>([
    18, 78,
  ]);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<{
    person: Partner;
    target: string;
    key: string;
    memberAction: boolean;
    socketBlocked: boolean;
  } | null>(null);
  const [reportDetails, setReportDetails] = useState<Partner | null>(null);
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
  const isBlocked = (row: SidebarPerson) =>
    row.blocked ||
    blockedIds.includes(row.person.guestId) ||
    reportsFor(row.person).length > 0;
  const isMuted = (row: SidebarPerson) =>
    Boolean(row.thread?.muted) ||
    Boolean(
      features?.mutedPeople.includes(row.profile?.id ?? row.person.guestId),
    );
  const matching = rows.filter((row) => {
    if (mode === "members") return row.inRoom;
    if (selection === "blocked") return isBlocked(row);
    if (isBlocked(row)) return false;
    if (mode === "chats") {
      if (row.profile?.canReopen && !row.chat && selection !== "favorites")
        return false;
      switch (selection) {
        case "room":
          return false;
        case "unread":
          return (
            !isMuted(row) &&
            (row.chat?.unread ?? 0) + (row.thread?.unread ?? 0) > 0
          );
        case "chats":
          return !!row.chat || !!row.thread || row.favorite;
        case "favorites":
          return row.favorite;
        default:
          return !!row.chat || !!row.thread || row.favorite;
      }
    }
    switch (selection) {
      case "room":
        return row.inRoom;
      case "chats":
        return !!row.chat || !!row.thread;
      case "favorites":
        return row.favorite;
      default:
        return true;
    }
  });
  const filter = usePeopleFilter(
    matching.map((row) => row.person),
    roomSlug
      ? `${mode === "members" ? "room-members" : mode === "chats" ? "chats" : "people"}:${roomSlug}`
      : undefined,
  );
  const shown = new Set(filter.shown.map((person) => person.guestId));
  const ageFiltering = memberAgeRange[0] !== 18 || memberAgeRange[1] !== 78;
  const visible = matching.filter((row) => {
    if (!shown.has(row.person.guestId)) return false;
    if (mode !== "members") return true;
    const category: MemberCategory =
      row.person.role === "moderator"
        ? "Moderators"
        : row.person.avatar === "female"
          ? "Woman"
          : row.person.avatar === "male"
            ? "Man"
            : row.person.avatar === "trans"
              ? "Non-binary"
              : "Other";
    return (
      memberCategories.includes(category) &&
      (!ageFiltering ||
        (row.person.age !== undefined &&
          row.person.age >= memberAgeRange[0] &&
          row.person.age <= memberAgeRange[1] + 2))
    );
  });
  const availableRooms: DisplayRoom[] =
    roomHistory ??
    (currentRoom
      ? [
          {
            ...currentRoom,
            slug: roomSlug ?? "",
            memberCount: members.filter((member) => member.role !== "moderator")
              .length,
          },
        ]
      : []);
  const roomRows =
    mode === "chats" &&
    (selection === "all" ||
      selection === "room" ||
      selection === "favorites" ||
      selection === "unread")
      ? availableRooms
          .filter(
            (room) =>
              (selection !== "favorites" || room.favorite) &&
              (selection !== "unread" ||
                (!room.muted && (room.unread ?? 0) > 0)) &&
              room.name
                .toLowerCase()
                .includes(filter.query.trim().toLowerCase()),
          )
          .sort((a, b) => {
            const activity = (room: DisplayRoom) =>
              Math.max(
                Date.parse(room.lastActivityAt ?? "") || 0,
                Date.parse(room.lastWroteAt ?? "") || 0,
              );
            return (
              activity(b) - activity(a) ||
              (activity(a) === 0
                ? (Date.parse(b.visitedAt ?? "") || 0) -
                  (Date.parse(a.visitedAt ?? "") || 0)
                : 0)
            );
          })
      : [];
  const sectionFor = (row: SidebarPerson): Section =>
    isBlocked(row)
      ? "blocked"
      : mode === "chats" && row.favorite
        ? "favorites"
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
    if (mode === "members")
      return a.person.nickname.localeCompare(
        b.person.nickname,
        i18n.resolvedLanguage,
        { sensitivity: "base" },
      );
    if (mode === "chats" && a.favorite !== b.favorite)
      return a.favorite ? -1 : 1;
    const section = sectionOrder[sectionFor(a)] - sectionOrder[sectionFor(b)];
    if (section || selection !== "chats") return section;
    const activity = (row: typeof a) =>
      [
        row.chat?.activityAt ?? "",
        row.thread && row.thread.unread > SIDEBAR_UNREAD_EXACT_LIMIT
          ? (row.thread.pausedPreview?.sentAt ?? "")
          : (row.thread?.entries
              .slice()
              .reverse()
              .find((entry) => !isStatus(entry))?.sentAt ?? ""),
      ]
        .sort()
        .at(-1) ?? "";
    return activity(b).localeCompare(activity(a));
  });
  const messageDisabled = (row: SidebarPerson) => {
    const memberAction =
      !!features &&
      (Boolean(row.profile) || features.canOpenProfile(row.person.guestId));
    return (
      !memberAction &&
      !row.thread &&
      (isBlocked(row) ||
        blockedByIds.includes(row.person.guestId) ||
        (!row.inRoom && !memberAction))
    );
  };
  const rowIds = [
    ...visible
      .filter((row) => mode !== "chats" || row.person.guestId !== selfGuestId)
      .map((row) => `person:${row.person.guestId}`),
    ...roomRows.map((room) => `room:${room.slug}`),
  ];
  const stopId =
    focusedRow && rowIds.includes(focusedRow) ? focusedRow : rowIds[0];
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
  const peopleControls = (
    <>
      <SearchField
        value={filter.query}
        onChange={filter.setQuery}
        label={t(mode === "chats" ? "room.searchChats" : "dm.search")}
        clearLabel={t("roomSearch.clear")}
        type="search"
        inset={mode === "chats"}
      />
      {mode !== "chats" && (
        <h3 className="px-2 text-sm font-semibold text-neutral-300">
          {typeof maxMembers === "number"
            ? t("room.membersOfMax", { count, max: maxMembers })
            : t("room.members", { count })}
        </h3>
      )}
      {mode === "all" && (
        <FilterTabs
          label={t("peopleFilter.categories")}
          value={selection}
          onChange={setSelection}
          options={(
            ["all", "room", "chats", "favorites", "blocked"] as const
          ).map((value) => ({ value, label: t(`peopleFilter.${value}`) }))}
          inset={false}
          toolbar={false}
        />
      )}
      {mode === "chats" && (
        <FilterTabs
          label={t("room.filterChats")}
          value={selection}
          onChange={setSelection}
          options={[
            { value: "all", label: t("peopleFilter.all") },
            { value: "unread", label: t("room.unreadFilter") },
            { value: "room", label: t("room.rooms") },
            { value: "chats", label: t("room.peopleButton") },
            { value: "favorites", label: t("peopleFilter.favorites") },
            { value: "blocked", label: t("peopleFilter.blocked") },
          ]}
        />
      )}
      {mode !== "chats" && (
        <PeopleFilterChips filter={filter} label={t("dm.filter")} compact />
      )}
    </>
  );

  return (
    <div className="people-panel">
      <div className="people-panel-title">
        <SidebarHeading>
          <h3 className="text-sidebar-title tracking-sidebar-title">
            {t(
              mode === "members"
                ? "room.peopleButton"
                : mode === "chats"
                  ? "room.chats"
                  : "room.panel",
            )}
          </h3>
          {mode === "chats" && onBrowseRooms && (
            <button
              type="button"
              onClick={onBrowseRooms}
              aria-current={roomsSelected ? "page" : undefined}
              className={`inline-flex items-center gap-inline-compact rounded-lg border-0 px-inline-loose py-2 text-label! font-semibold! ${roomsSelected ? "bg-surface-tab-selected text-text-tab-selected" : "bg-surface-tab text-text-tab hover:bg-surface-hover"}`}
            >
              <Compass size={16} aria-hidden="true" />
              {t("room.rooms")}
            </button>
          )}
          {mode === "members" && (
            <div className="flex items-center gap-2">
              <MemberFilters
                selectedCategories={memberCategories}
                onCategoriesChange={setMemberCategories}
                ageRange={memberAgeRange}
                onAgeRangeChange={setMemberAgeRange}
                categoryLabels={{
                  Woman: t("avatar.female"),
                  Man: t("avatar.male"),
                  "Non-binary": t("avatar.trans"),
                  Other: t("avatar.other"),
                }}
                categoryIcons={{ "Non-binary": Transgender }}
                extraActive={filter.filtering}
              >
                <SearchField
                  value={filter.query}
                  onChange={filter.setQuery}
                  label={t("dm.search")}
                  clearLabel={t("roomSearch.clear")}
                  type="search"
                />
                <p className="px-2 text-sm font-semibold text-neutral-300">
                  {typeof maxMembers === "number"
                    ? t("room.membersOfMax", { count, max: maxMembers })
                    : t("room.members", { count })}
                </p>
              </MemberFilters>
              {onClose && (
                <IconButton>
                  <button
                    type="button"
                    className="md:hidden"
                    aria-label={t("room.closePanel")}
                    onClick={onClose}
                  >
                    <X aria-hidden="true" size={21} />
                  </button>
                </IconButton>
              )}
            </div>
          )}
        </SidebarHeading>
      </div>
      <SidebarContent
        controls={
          mode === "members" ? undefined : mode === "chats" ? (
            peopleControls
          ) : (
            <div className="flex flex-col gap-3 px-4 pb-3">
              {peopleControls}
            </div>
          )
        }
      >
        <div className="space-y-2 pb-3 empty:hidden">
          <ErrorAlert code={error} />
          <ErrorAlert code={roomHistoryError} />
          {(
            [
              "chats",
              "favorites",
              "blocked",
              "reports",
              "staffReports",
            ] as const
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
        </div>
        {!visible.length &&
          roomRows.length === 0 &&
          !lists.chats.loading &&
          !lists.favorites.loading &&
          !lists.blocked.loading &&
          !lists.reports.loading &&
          !lists.staffReports.loading && (
            <SidebarListEmpty>
              {t(mode === "chats" ? "room.noChats" : "dm.noMatches")}
            </SidebarListEmpty>
          )}
        <SidebarList
          kind={mode === "members" ? "member" : "chat"}
          label={t("peopleFilter.list")}
          onFocusedChange={setFocusedRow}
        >
          <IdentityProvider value={names}>
            <ul
              aria-label={t("peopleFilter.list")}
              className={`${mode === "members" ? "space-y-0.5" : "space-y-1"} text-sm`}
            >
              {visible.map((row, index) => {
                const { person, thread, chat, profile } = row;
                const previous = visible[index - 1];
                const section = sectionFor(row);
                const startsSection =
                  mode !== "members" &&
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
                const muted = isMuted(row);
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
                const canReport =
                  person.role !== "moderator" &&
                  (memberAction || !!onReportPerson);
                const lastStatus = thread?.entries
                  .slice()
                  .reverse()
                  .find(isStatus);
                const pausedEntry = thread?.pausedPreview
                  ? thread.entries.find(
                      (entry) =>
                        !isStatus(entry) &&
                        entry.id === thread.pausedPreview?.id,
                    )
                  : undefined;
                const statusAfterPause =
                  lastStatus &&
                  (!thread?.pausedPreview ||
                    (pausedEntry
                      ? thread.entries.indexOf(lastStatus) >
                        thread.entries.indexOf(pausedEntry)
                      : lastStatus.sentAt >= thread.pausedPreview.sentAt));
                const directEntry =
                  thread && thread.unread > SIDEBAR_UNREAD_EXACT_LIMIT
                    ? statusAfterPause
                      ? lastStatus
                      : pausedEntry
                    : thread?.entries.at(-1);
                const directPreview = directEntry
                  ? isStatus(directEntry)
                    ? {
                        text: t(`dm.${directEntry.event}`, {
                          name: directEntry.self ? t("members.you") : name,
                        }),
                        own: false,
                        sentAt: directEntry.sentAt,
                      }
                    : {
                        text: directEntry.banned
                          ? t("room.bannedMessage")
                          : directEntry.text,
                        own: directEntry.fromGuestId === selfGuestId,
                        sentAt: directEntry.sentAt,
                      }
                  : undefined;
                const chatPreviews = [
                  ...[chat, row.blockedPerson].flatMap((activity) => {
                    if (!activity) return [];
                    const event = activity.lastEvent;
                    return [
                      activity.lastMessage,
                      event
                        ? {
                            text: t(
                              event.event === "accepted"
                                ? event.own
                                  ? "members.youAcceptedContact"
                                  : "members.personAcceptedContact"
                                : event.event === "declined"
                                  ? "members.youDeclinedContact"
                                  : event.own
                                    ? `members.chatEvents.${event.event}`
                                    : event.event === "blocked"
                                      ? "members.blockedBy"
                                      : "members.unblockedBy",
                              { name },
                            ),
                            own: false,
                            sentAt: event.sentAt,
                            expiresAt: event.expiresAt,
                          }
                        : undefined,
                    ];
                  }),
                  directPreview,
                ].filter((preview) => preview !== undefined);
                return (
                  <li
                    key={person.guestId}
                    className={startsSection && previous ? "pt-4" : undefined}
                  >
                    {startsSection && (
                      <h4 className="px-2 pb-1 text-xs font-semibold text-neutral-400">
                        {section === "favorites" &&
                        mode === "chats" &&
                        features?.simulation &&
                        !isTestingRoom(roomSlug ?? "")
                          ? t("admin.members.title", {
                              title: t("peopleFilter.favorites"),
                            })
                          : t(sectionLabels[section])}
                      </h4>
                    )}
                    <PersonListRow
                      person={person}
                      navigationId={`person:${person.guestId}`}
                      tabIndex={
                        mode === "all"
                          ? undefined
                          : stopId === `person:${person.guestId}`
                            ? 0
                            : -1
                      }
                      chatRow={mode === "chats"}
                      memberRow={mode === "members"}
                      selected={
                        mode === "chats" &&
                        !!selectedPerson &&
                        (person.guestId === selectedPerson ||
                          profile?.id === selectedPerson)
                      }
                      muted={muted}
                      self={own}
                      blocked={blocked}
                      favorite={row.favorite}
                      reported={personReports.length > 0}
                      blockedBy={blockedBy}
                      unread={
                        muted ? 0 : (thread?.unread ?? 0) + (chat?.unread ?? 0)
                      }
                      chatPreviews={mode === "chats" ? chatPreviews : undefined}
                      clockOffset={
                        row.blockedPerson
                          ? lists.blocked.clockOffset
                          : lists.chats.clockOffset
                      }
                      presence={
                        mode === "chats"
                          ? row.inRoom
                            ? true
                            : thread?.present
                          : undefined
                      }
                      onMessage={
                        own
                          ? undefined
                          : () =>
                              chat || (!row.inRoom && memberAction)
                                ? onOpenFavorite(target)
                                : onOpen(person)
                      }
                      messageDisabled={messageDisabled(row)}
                      actions={
                        !own
                          ? (openProfile) => (
                              <ActionMenu
                                label={t("person.actions", { name })}
                                tabIndex={
                                  mode === "all"
                                    ? undefined
                                    : messageDisabled(row) &&
                                        stopId === `person:${person.guestId}`
                                      ? 0
                                      : -1
                                }
                                listButton={
                                  mode === "chats" || mode === "members"
                                }
                                triggerClassName="grid size-9 shrink-0 place-items-center rounded text-neutral-400 outline-none hover:bg-neutral-700 hover:text-neutral-100 data-focus:outline-2 data-focus:outline-indigo-400 data-open:bg-neutral-700"
                              >
                                <ActionMenuItem onClick={openProfile}>
                                  <UserRound
                                    aria-hidden="true"
                                    className="size-4"
                                  />
                                  {t("person.viewProfile")}
                                </ActionMenuItem>
                                {favoritable && (
                                  <FavoritePersonAction
                                    favorite={row.favorite}
                                    unavailable={blocked || blockedBy}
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
                                  />
                                )}
                                {(thread || memberAction) &&
                                  !blocked &&
                                  !blockedBy && (
                                    <ActionMenuItem
                                      onClick={() => {
                                        if (memberAction)
                                          features?.setMuted(target, !muted);
                                        if (thread && !memberAction)
                                          onSetMuted(person.guestId, !muted);
                                      }}
                                    >
                                      <Bell
                                        aria-hidden="true"
                                        size={18}
                                        fill={muted ? "none" : "currentColor"}
                                      />
                                      {t(
                                        muted
                                          ? "dm.unmuteAction"
                                          : "dm.muteAction",
                                      )}
                                    </ActionMenuItem>
                                  )}
                                {!row.favorite &&
                                  !blocked &&
                                  (chat || (thread && onRemoveChat)) && (
                                    <ActionMenuItem
                                      onClick={() =>
                                        run(async () => {
                                          if (chat)
                                            await act(
                                              "hide-chat",
                                              chat.profile.id,
                                            );
                                          if (thread)
                                            onRemoveChat?.(person.guestId);
                                        })
                                      }
                                    >
                                      <ListMinus aria-hidden="true" size={18} />
                                      {t("dm.removeFromList")}
                                    </ActionMenuItem>
                                  )}
                                {person.role !== "moderator" &&
                                  personReports.length === 0 && (
                                    <BlockPersonAction
                                      blocked={blocked}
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
                                    />
                                  )}
                                {canReport &&
                                  reportLookupReady &&
                                  personReports.length === 0 && (
                                    <ActionMenuItem
                                      onClick={() => {
                                        if (onOpenReport) {
                                          onOpenReport(person);
                                          return;
                                        }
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
                                      {t("person.reportPerson")}
                                    </ActionMenuItem>
                                  )}
                                {personReports.length > 0 && (
                                  <ActionMenuItem
                                    onClick={() => {
                                      if (onOpenReport) onOpenReport(person);
                                      else setReportDetails(person);
                                    }}
                                  >
                                    <Flag
                                      aria-hidden="true"
                                      size={18}
                                      fill="currentColor"
                                    />
                                    {t("report.view")}
                                  </ActionMenuItem>
                                )}
                              </ActionMenu>
                            )
                          : undefined
                      }
                    />
                    {status && (
                      <p className="pl-2 text-xs text-neutral-400">{status}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </IdentityProvider>
          {roomRows.length > 0 && (
            <section className="mt-4">
              <h4 className="px-2 pb-1 text-xs font-semibold text-neutral-400">
                {t("room.rooms")}
              </h4>
              {roomRows.map((room) => (
                <SidebarListItem
                  key={room.slug}
                  id={room.slug}
                  navigationId={`room:${room.slug}`}
                  tabIndex={stopId === `room:${room.slug}` ? 0 : -1}
                  name={room.name}
                  avatar={
                    <Avatar kind="room" color="lavender" theme={room.theme} />
                  }
                  summary={
                    <>
                      {room.memberCount !== undefined && (
                        <>
                          {t("here", { count: room.memberCount })}
                          {room.lastWroteAt && " · "}
                        </>
                      )}
                      {room.lastWroteAt && (
                        <RelativeTimestamp
                          sentAt={room.lastWroteAt}
                          roomActivity
                        />
                      )}
                    </>
                  }
                  selected={room.selected}
                  highlighted={!room.muted && (room.unread ?? 0) > 0}
                  description={
                    !room.muted && room.unread
                      ? room.unread > SIDEBAR_UNREAD_EXACT_LIMIT
                        ? t("dm.unreadOverflow", {
                            limit: SIDEBAR_UNREAD_EXACT_LIMIT,
                          })
                        : t("dm.unread", { count: room.unread })
                      : undefined
                  }
                  badges={
                    !room.muted &&
                    room.unread !== undefined &&
                    room.unread > 1 ? (
                      <UnreadCountBadge>
                        {room.unread > SIDEBAR_UNREAD_EXACT_LIMIT
                          ? `${SIDEBAR_UNREAD_EXACT_LIMIT}+`
                          : room.unread}
                      </UnreadCountBadge>
                    ) : undefined
                  }
                  leadingBadges={
                    <>
                      {room.favorite && <FavoriteTag />}
                      {room.muted && <MutedTag />}
                    </>
                  }
                  onOpen={() => room.onOpen()}
                  actions={
                    room.onFavorite ? (
                      <RoomActionMenu
                        name={room.name}
                        tabIndex={-1}
                        content={
                          <MoreHorizontal size={20} aria-hidden="true" />
                        }
                        listButton
                        favorite={Boolean(room.favorite)}
                        notificationsOff={Boolean(room.muted)}
                        onFavorite={room.onFavorite}
                        onToggleNotifications={room.onToggleNotifications}
                        onRemove={room.favorite ? undefined : room.onRemove}
                      />
                    ) : (
                      room.onRemove && (
                        <ActionMenu
                          label={t("person.actions", { name: room.name })}
                          listButton
                          tabIndex={-1}
                        >
                          <ActionMenuItem onClick={room.onRemove}>
                            <ListMinus aria-hidden="true" size={18} />
                            {t("dm.removeFromList")}
                          </ActionMenuItem>
                        </ActionMenu>
                      )
                    )
                  }
                />
              ))}
            </section>
          )}
        </SidebarList>
      </SidebarContent>
      {report && (
        <ReportDialog
          open
          title={t("report.personTitle", { name: report.person.nickname })}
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
              refreshReports();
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
        <ReportDetails
          onClose={() => setReportDetails(null)}
          title={t("report.personTitle", {
            name: reportDetails.nickname,
          })}
          reports={reportsFor(reportDetails)}
          onWithdraw={async () => {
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
              if (unblocked && !unblocked.ok) throw new Error(unblocked.error);
            }
            refreshReports();
          }}
        />
      )}
    </div>
  );
}

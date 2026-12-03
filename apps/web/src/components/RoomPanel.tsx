import {
  Disclosure,
  DisclosureButton,
  DisclosurePanel,
} from "@headlessui/react";
import { ChevronDown, MessageSquare } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { Partner } from "../chat/direct";
import type { DirectApi, Member } from "../chat/useChat";
import { PeopleList, PersonListRow, ThreadSection } from "./DirectLists";
import { parseAvatar } from "../chat/avatar";
import { PeopleFilterChips, usePeopleFilter } from "./PeopleFilter";
import { SearchBox } from "./SearchBox";
import { useMemberFeatures } from "./MemberFeatures";
import { ErrorAlert } from "./ErrorAlert";
import type { MemberProfile } from "../../../../shared/memberProtocol.mjs";

function FavoritesList({ onOpen }: { onOpen: (target: string) => void }) {
  const { t } = useTranslation();
  const features = useMemberFeatures();
  const request = features?.request;
  const [people, setPeople] = useState<MemberProfile[]>([]);
  const [page, setPage] = useState(1);
  const [nextPage, setNextPage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    void request({ action: "favorites", page }, controller.signal)
      .then((result) => {
        if (result.kind !== "favorites") throw new Error("unavailable");
        setPeople((previous) =>
          page === 1 ? result.people : [...previous, ...result.people],
        );
        setNextPage(result.nextPage);
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted)
          setError(failure instanceof Error ? failure.message : "unavailable");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [request, page, retry]);

  return (
    <div className="panel-list">
      <ErrorAlert code={error} />
      {error && (
        <button
          type="button"
          className="text-sm underline"
          onClick={() => setRetry((value) => value + 1)}
        >
          {t("members.retryFavorites")}
        </button>
      )}
      {!loading && !error && !people.length && (
        <p className="text-sm text-neutral-500">{t("members.noFavorites")}</p>
      )}
      <ul className="space-y-1 text-sm">
        {people.map((person) => (
          <li key={person.id}>
            <PersonListRow
              person={{
                guestId: person.id,
                nickname: person.nickname,
                role: "member",
                avatar: parseAvatar(person.avatar),
                picture: person.picture ?? undefined,
                age: person.age ?? undefined,
              }}
              actions={
                <button
                  type="button"
                  onClick={() => onOpen(person.id)}
                  aria-label={t("person.message", { name: person.nickname })}
                  title={t("person.message", { name: person.nickname })}
                  className="grid size-9 shrink-0 place-items-center rounded text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
                >
                  <MessageSquare aria-hidden="true" className="size-4" />
                </button>
              }
            />
          </li>
        ))}
      </ul>
      {nextPage && !error && (
        <button
          type="button"
          disabled={loading}
          className="px-2 py-1 text-sm underline disabled:opacity-50"
          onClick={() => setPage((value) => value + 1)}
        >
          {t("members.moreFavorites")}
        </button>
      )}
    </div>
  );
}

// One part of the panel, which opens and closes. The open ones share the height of the panel equally (see `panel-section`
// in index.css), and the closed ones are only their heading.
function PanelSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Disclosure as="section" defaultOpen className="panel-section">
      <h3>
        <DisclosureButton className="group flex h-8 w-full items-center justify-between gap-2 rounded px-2 text-left text-sm font-semibold text-neutral-300 outline-none -outline-offset-2 hover:bg-neutral-800 hover:text-neutral-100 data-focus:outline-2 data-focus:outline-solid data-focus:outline-indigo-400">
          {title}
          <ChevronDown
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-neutral-400 transition-transform duration-200 group-data-open:rotate-180"
          />
        </DisclosureButton>
      </h3>
      <DisclosurePanel
        transition
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden pt-2 transition-opacity duration-200 data-closed:opacity-0"
      >
        {children}
      </DisclosurePanel>
    </Disclosure>
  );
}

// The people in the room and the private conversations: a sidebar on wide screens.
export function RoomPanel({
  roomSlug,
  members,
  maxMembers,
  selfGuestId,
  threads,
  onOpen,
  onSetMuted,
  blockedIds,
  blockedByIds,
  onSetBlocked,
  onOpenFavorite,
}: {
  roomSlug?: string;
  members: Member[];
  // Absent or null means the room has no limit.
  maxMembers?: number | null;
  selfGuestId: string;
  // Who the message box writes to privately now, if anybody.
  threads: DirectApi["threads"];
  onOpen: (partner: Partner) => void;
  onSetMuted: (guestId: string, muted: boolean) => void;
  blockedIds: string[];
  blockedByIds: string[];
  onSetBlocked: (guestId: string, blocked: boolean) => void;
  onOpenFavorite: (target: string) => void;
}) {
  const { t } = useTranslation();
  const features = useMemberFeatures();
  const filter = usePeopleFilter(
    members,
    roomSlug ? `people:${roomSlug}` : undefined,
  );
  const participantCount = members.filter(
    (member) => member.role !== "moderator",
  ).length;
  // The search is for the conversations too: by who they are with.
  const needle = filter.query.trim().toLowerCase();
  const shownThreads = threads.filter((thread) =>
    thread.nickname.toLowerCase().includes(needle),
  );

  return (
    <div className="flex h-full flex-col gap-5">
      <SearchBox
        value={filter.query}
        onChange={filter.setQuery}
        label={t("dm.search")}
      />

      <PanelSection
        title={
          typeof maxMembers === "number"
            ? t("room.membersOfMax", {
                count: participantCount,
                max: maxMembers,
              })
            : t("room.members", { count: participantCount })
        }
      >
        <PeopleFilterChips filter={filter} label={t("dm.filter")} compact />
        <div className="panel-list">
          <PeopleList
            members={filter.shown}
            selfGuestId={selfGuestId}
            blockedIds={blockedIds}
            blockedByIds={blockedByIds}
            onOpen={onOpen}
          />
          {filter.filtering && filter.shown.length === 0 && (
            <p className="text-sm text-neutral-500">{t("dm.noMatches")}</p>
          )}
        </div>
      </PanelSection>

      <PanelSection title={t("dm.heading")}>
        <ThreadSection
          className="min-h-0 flex-1"
          showHeading={false}
          threads={shownThreads}
          searching={needle !== ""}
          blockedIds={blockedIds}
          onOpen={onOpen}
          onSetMuted={onSetMuted}
          onSetBlocked={onSetBlocked}
        />
      </PanelSection>
      {features && (
        <PanelSection
          title={
            features.simulationFavoritesOnly
              ? t("admin.members.title", { title: t("members.favorites") })
              : t("members.favorites")
          }
        >
          <FavoritesList
            key={`${features.favoritesRevision}:${features.revision}`}
            onOpen={onOpenFavorite}
          />
        </PanelSection>
      )}
    </div>
  );
}

import { MessageSquare, Ban, Flag, Star } from "lucide-react";
import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { DirectThread, Partner } from "../chat/direct";
import { PLAIN_AVATAR } from "../chat/avatar";
import type { Member } from "../chat/useChat";
import { AvatarIcon, GenderMark } from "./Avatar";
import { ThreadActions } from "./ThreadActions";
import {
  IdentityName,
  IdentityProfile,
  useIdentityNames,
  useIdentityProfile,
} from "./Identity";
import { SectionHeading } from "./Typography";

const nameClass = (role: Partner["role"]) =>
  role === "moderator" ? "font-bold text-green-400" : undefined;

// Marks somebody the guest has blocked, in words as well as the icon; with `compact` it is only the symbol, and the
// words are for the tooltip and screen readers, where a row has no room for them.
export function BlockedTag({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const label = t("dm.blockedTag");

  return (
    <span
      title={compact ? label : undefined}
      className={
        compact
          ? "inline-flex shrink-0 text-red-300"
          : "inline-flex shrink-0 items-center gap-1 rounded bg-red-500/15 px-1.5 py-0.5 text-xs font-semibold text-red-300"
      }
    >
      <Ban aria-hidden="true" className={compact ? "h-3.5 w-3.5" : "h-3 w-3"} />
      <span className={compact ? "sr-only" : undefined}>{label}</span>
    </span>
  );
}

// Marks somebody who has blocked the guest: nothing written to them gets through.
export function BlockedByTag({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const label = t("dm.blockedByTag");

  return (
    <span
      title={compact ? label : undefined}
      className={
        compact
          ? "inline-flex shrink-0 text-neutral-400"
          : "inline-flex shrink-0 items-center gap-1 rounded bg-neutral-700 px-1.5 py-0.5 text-xs font-semibold text-neutral-300"
      }
    >
      <Ban aria-hidden="true" className={compact ? "h-3.5 w-3.5" : "h-3 w-3"} />
      <span className={compact ? "sr-only" : undefined}>{label}</span>
    </span>
  );
}

export function PersonStatusTags({
  favorite = false,
  blocked = false,
  reported = false,
  compact = false,
  onViewReport,
  reportTitle,
}: {
  favorite?: boolean;
  blocked?: boolean;
  reported?: boolean;
  compact?: boolean;
  onViewReport?: () => void;
  reportTitle?: string;
}) {
  const { t } = useTranslation();
  const tag = (label: string, icon: ReactNode) => (
    <span
      title={label}
      className={
        compact
          ? "inline-flex shrink-0 text-amber-300"
          : "inline-flex shrink-0 items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-xs font-semibold text-amber-300"
      }
    >
      {icon}
      <span className={compact ? "sr-only" : undefined}>{label}</span>
    </span>
  );
  return (
    <>
      {favorite &&
        tag(
          t("dm.favoriteTag"),
          <Star
            aria-hidden="true"
            className="size-3.5 fill-yellow-400 text-yellow-400"
          />,
        )}
      {blocked && <BlockedTag compact={compact} />}
      {reported &&
        (onViewReport ? (
          <button
            type="button"
            title={reportTitle ?? t("peopleFilter.reported")}
            tabIndex={-1}
            onClick={(event) => {
              event.stopPropagation();
              onViewReport();
            }}
            className={`inline-flex shrink-0 items-center gap-1 rounded text-xs font-semibold text-amber-300 outline-none focus-visible:outline-2 focus-visible:outline-indigo-400 ${compact ? "" : "bg-amber-500/15 px-1.5 py-0.5 hover:bg-amber-500/25"}`}
          >
            <Flag aria-hidden="true" className="size-3" />
            <span className={compact ? "sr-only" : undefined}>
              {t("report.tag")}
            </span>
          </button>
        ) : (
          tag(
            t("peopleFilter.reported"),
            <Flag aria-hidden="true" className="size-3.5" />,
          )
        ))}
    </>
  );
}

// How old somebody said they are, shown small next to their name.
function AgeBadge({ age }: { age?: number }) {
  const { t } = useTranslation();

  if (age === undefined) return null;

  return (
    <span className="shrink-0 text-xs text-neutral-400">
      <span aria-hidden="true">{age}</span>
      <span className="sr-only">{t("profile.years", { count: age })}</span>
    </span>
  );
}

export function PersonListRow({
  person,
  self = false,
  blocked = false,
  blockedBy = false,
  favorite = false,
  reported = false,
  unread = 0,
  actions,
  onMessage,
  messageDisabled = false,
}: {
  person: Partner;
  self?: boolean;
  blocked?: boolean;
  blockedBy?: boolean;
  favorite?: boolean;
  reported?: boolean;
  unread?: number;
  actions?: ReactNode | ((openProfile: () => void) => ReactNode);
  onMessage?: () => void;
  messageDisabled?: boolean;
}) {
  const { t } = useTranslation();
  const names = useIdentityNames();
  const { openProfile, dialog } = useIdentityProfile(person);
  const showTrailing = unread > 0 || (!self && person.age !== undefined);
  const content = (
    <>
      {/* The name takes what is left, so that the symbols after it sit at the right edge. */}
      <span
        className={`min-w-0 ${self ? "" : "flex-1"} ${nameClass(person.role) ?? ""}`}
      >
        <IdentityName person={person} />
      </span>
      {!self && <GenderMark avatar={person.avatar} picture={person.picture} />}
      {self && (
        <span className="shrink-0 text-neutral-500">({t("room.you")})</span>
      )}
      <PersonStatusTags
        favorite={favorite}
        blocked={blocked}
        reported={reported}
        compact
      />
      {blockedBy && !blocked && <BlockedByTag compact />}
      {showTrailing && (
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {unread > 0 && (
            <>
              <span
                aria-hidden="true"
                className="rounded-full bg-amber-400 px-2 text-xs font-bold text-neutral-950"
              >
                {unread}
              </span>
              <span className="sr-only">
                {" "}
                {t("dm.unread", { count: unread })}
              </span>
            </>
          )}
          {!self && <AgeBadge age={person.age} />}
        </span>
      )}
    </>
  );
  const contentClass =
    "flex h-9 min-w-0 flex-1 items-center gap-2 rounded px-2 py-1 text-left";
  const unreadClass =
    "bg-amber-400/15 ring-1 ring-inset ring-amber-400 motion-safe:animate-pulse";

  return (
    <div
      data-testid="person-row"
      className={`flex min-w-0 items-center gap-1 rounded ${
        onMessage && !self
          ? ""
          : unread > 0
            ? unreadClass
            : self
              ? "bg-neutral-800/40"
              : ""
      }`}
    >
      {onMessage && !self ? (
        <button
          type="button"
          data-testid="person-message"
          aria-label={t("person.message", { name: names.label(person) })}
          title={t("person.message", { name: names.label(person, true) })}
          disabled={messageDisabled}
          onClick={onMessage}
          className={`${contentClass} disabled:opacity-40 ${unread > 0 ? `${unreadClass} enabled:hover:bg-amber-400/25` : "enabled:hover:bg-neutral-800"}`}
        >
          <AvatarIcon
            avatar={person.avatar}
            picture={person.picture}
            moderator={person.role === "moderator"}
            small
          />
          {content}
        </button>
      ) : (
        <IdentityProfile
          person={person}
          listButton
          className={`${contentClass} hover:bg-neutral-800`}
        >
          <AvatarIcon
            avatar={person.avatar}
            picture={person.picture}
            moderator={person.role === "moderator"}
            small
          />
          {content}
        </IdentityProfile>
      )}
      {!self && (
        <div className="flex shrink-0 items-center">
          {typeof actions === "function" ? actions(openProfile) : actions}
        </div>
      )}
      {dialog}
    </div>
  );
}

// Names and avatars open profiles; the message button opens a private conversation.
function PeopleListView({
  members,
  selfGuestId,
  blockedIds,
  blockedByIds,
  onOpen,
}: {
  members: Member[];
  selfGuestId: string;
  blockedIds: string[];
  // Whoever has blocked the guest is greyed out: there is nothing to write to them.
  blockedByIds: string[];
  onOpen: (partner: Partner) => void;
}) {
  const { t } = useTranslation();
  const names = useIdentityNames();

  return (
    <ul aria-label={t("room.people")} className="space-y-1 text-sm">
      {members.map((member) => {
        const role = member.role ?? "guest";
        const avatar = member.avatar ?? PLAIN_AVATAR;
        const partner: Partner = {
          guestId: member.guestId,
          nickname: member.nickname,
          role,
          avatar,
          age: member.age,
          ...(member.picture ? { picture: member.picture } : {}),
        };
        const blocked = blockedIds.includes(member.guestId);
        const blockedBy = blockedByIds.includes(member.guestId);

        return (
          <li key={member.guestId}>
            <PersonListRow
              person={partner}
              self={member.guestId === selfGuestId}
              blocked={blocked}
              blockedBy={blockedBy}
              actions={
                member.guestId !== selfGuestId && (
                  <button
                    type="button"
                    data-testid="person-message"
                    disabled={blockedBy}
                    onClick={() => onOpen(partner)}
                    aria-label={t("person.message", {
                      name: names.label(member),
                    })}
                    title={t("person.message", {
                      name: names.label(member, true),
                    })}
                    className="grid size-9 shrink-0 place-items-center rounded text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100 disabled:opacity-40 disabled:hover:bg-transparent"
                  >
                    <MessageSquare aria-hidden="true" className="h-4 w-4" />
                  </button>
                )
              }
            />
          </li>
        );
      })}
    </ul>
  );
}
export const PeopleList = memo(PeopleListView);

// Conversations with something in them, the one with the latest activity first. One with new words pulses (unless the
// person has asked for less motion) and shows a count, which is also what a screen reader is told.
export function ThreadList({
  threads,
  searching = false,
  blockedIds,
  onOpen,
  onSetMuted,
  onSetBlocked,
}: {
  threads: DirectThread[];
  // The list is narrowed by a search, so that having none to show is no news about the conversations.
  searching?: boolean;
  blockedIds: string[];
  onOpen: (partner: Partner) => void;
  onSetMuted: (guestId: string, muted: boolean) => void;
  onSetBlocked: (guestId: string, blocked: boolean) => void;
}) {
  const { t } = useTranslation();
  const names = useIdentityNames();
  const list = useRef<HTMLUListElement>(null);
  const [menuWidth, setMenuWidth] = useState<number>();

  useEffect(() => {
    const element = list.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setMenuWidth(entry.contentRect.width || undefined);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [threads.length]);

  if (threads.length === 0) {
    return (
      <p className="text-sm text-neutral-500">
        {t(searching ? "dm.noMatches" : "dm.none")}
      </p>
    );
  }

  return (
    <ul ref={list} aria-label={t("dm.list")} className="space-y-1 text-sm">
      {threads.map((thread) => (
        <li key={thread.guestId}>
          <PersonListRow
            person={thread}
            unread={thread.unread}
            blocked={blockedIds.includes(thread.guestId)}
            blockedBy={thread.blockedBy}
            actions={
              <>
                <button
                  type="button"
                  data-testid="person-message"
                  onClick={() => onOpen(thread)}
                  aria-label={t("person.message", {
                    name: names.label(thread),
                  })}
                  className="grid size-9 shrink-0 place-items-center rounded text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
                >
                  <MessageSquare aria-hidden="true" className="size-4" />
                </button>
                <ThreadActions
                  name={names.label(thread)}
                  thread={thread}
                  menuWidth={menuWidth}
                  blocked={blockedIds.includes(thread.guestId)}
                  onSetMuted={onSetMuted}
                  onSetBlocked={onSetBlocked}
                />
              </>
            }
          />
        </li>
      ))}
    </ul>
  );
}

// The conversations, above which the heading (where there is one) is. Not used up as a whole: the list scrolls.
export function ThreadSection({
  className = "",
  showHeading = true,
  threads,
  searching,
  blockedIds,
  onOpen,
  onSetMuted,
  onSetBlocked,
}: {
  // For where the section is given a height to share out: its list then scrolls.
  className?: string;
  // Off where the section has a heading of its own.
  showHeading?: boolean;
  threads: DirectThread[];
  searching?: boolean;
  blockedIds: string[];
  onOpen: (partner: Partner) => void;
  onSetMuted: (guestId: string, muted: boolean) => void;
  onSetBlocked: (guestId: string, blocked: boolean) => void;
}) {
  const { t } = useTranslation();

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      {showHeading && (
        <SectionHeading className="text-neutral-300">
          {t("dm.heading")}
        </SectionHeading>
      )}
      <div className="panel-list">
        <ThreadList
          threads={threads}
          searching={searching}
          blockedIds={blockedIds}
          onOpen={onOpen}
          onSetMuted={onSetMuted}
          onSetBlocked={onSetBlocked}
        />
      </div>
    </div>
  );
}

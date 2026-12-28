import { SIDEBAR_UNREAD_EXACT_LIMIT } from "../../../../shared/memberProtocol.mjs";
import { isRecord } from "../isRecord";
import { parseAge } from "../profile";
import type { Avatar } from "./avatar";
import { parseAvatar, PLAIN_AVATAR } from "./avatar";
import { parsePicture } from "./picture";
import { parseReactions, type Reaction } from "./reactions";
import type { Role } from "./types";

// The picture as a field to spread in, for the places that keep one only when there is one.
const withPicture = <Key extends string>(key: Key, value: unknown) => {
  const picture = parsePicture(value);

  return picture === undefined
    ? {}
    : ({ [key]: picture } as Record<Key, string>);
};

const withAge = (value: unknown) => {
  const age = parseAge(value);
  return age === undefined ? {} : { age };
};

// A message as the server sends it; once its author was banned the text is gone and only a placeholder is shown.
export interface DirectMessage {
  id: string;
  fromGuestId: string;
  fromNickname: string;
  fromRole: Role;
  fromAvatar: Avatar;
  fromPicture?: string;
  toGuestId: string;
  toNickname: string;
  toAvatar: Avatar;
  toPicture?: string;
  text: string;
  sentAt: string;
  banned?: boolean;
  // Kept here, in the two clients, because the server keeps nothing of a private message.
  reactions?: Reaction[];
}

// Something that happened to one of the two, shown in the conversation where it happened. `self` is the guest
// themselves, so both sides of a conversation can read the same history.
export interface DirectStatus {
  kind: "status";
  id: string;
  event: "left" | "rejoined" | "blockedYou" | "unblockedYou";
  sentAt: string;
  self?: true;
}

export type DirectEntry = DirectMessage | DirectStatus;

export const isStatus = (entry: DirectEntry): entry is DirectStatus =>
  "kind" in entry && entry.kind === "status";

export interface Partner {
  guestId: string;
  nickname: string;
  role: Role;
  avatar: Avatar;
  picture?: string;
  age?: number;
}

export interface DirectThread extends Partner {
  entries: DirectEntry[];
  unread: number;
  pausedPreview?: { id: string; sentAt: string } | null;
  // Whether they are connected, independently of which room they are in.
  present: boolean;
  // The guest asked not to be told about what this person writes: it still arrives, but is not counted as new.
  muted?: boolean;
  // This person has blocked the guest, so nothing the guest writes to them gets through.
  blockedBy?: boolean;
  hidden?: boolean;
}

const MAX_ENTRIES_PER_THREAD = 200;
const MAX_THREADS = 50;

export function parseDirectMessage(value: unknown): DirectMessage | undefined {
  if (!isRecord(value)) return undefined;

  const { id, fromGuestId, fromNickname, toGuestId, toNickname, text, sentAt } =
    value;

  if (
    typeof id !== "string" ||
    typeof fromGuestId !== "string" ||
    typeof fromNickname !== "string" ||
    typeof toGuestId !== "string" ||
    typeof toNickname !== "string" ||
    typeof text !== "string" ||
    typeof sentAt !== "string"
  ) {
    return undefined;
  }

  return {
    id,
    fromGuestId,
    fromNickname,
    fromRole: value.fromRole === "moderator" ? "moderator" : "guest",
    fromAvatar: parseAvatar(value.fromAvatar),
    ...withPicture("fromPicture", value.fromPicture),
    toGuestId,
    toNickname,
    toAvatar: parseAvatar(value.toAvatar),
    ...withPicture("toPicture", value.toPicture),
    text,
    sentAt,
  };
}

// The conversation with this partner gets the message and moves to the top, so the list is in order of activity.
export function addDirectMessage(
  threads: DirectThread[],
  partner: Partner,
  message: DirectMessage,
  unread: boolean,
): DirectThread[] {
  const existing = threads.find((thread) => thread.guestId === partner.guestId);

  if (existing?.entries.some((known) => known.id === message.id)) {
    return threads;
  }

  const count = Math.min(
    SIDEBAR_UNREAD_EXACT_LIMIT + 1,
    (existing?.unread ?? 0) + (unread && !existing?.muted ? 1 : 0),
  );
  const pausedPreview =
    count > SIDEBAR_UNREAD_EXACT_LIMIT
      ? (existing?.unread ?? 0) > SIDEBAR_UNREAD_EXACT_LIMIT
        ? (existing?.pausedPreview ?? null)
        : { id: message.id, sentAt: message.sentAt }
      : undefined;
  const updated: DirectThread = {
    ...withAge(existing?.age),
    ...partner,
    entries: [...(existing?.entries ?? []), message].slice(
      -MAX_ENTRIES_PER_THREAD,
    ),
    unread: count,
    ...(pausedPreview !== undefined ? { pausedPreview } : {}),
    // They just wrote, or were just written to, so they are here.
    present: true,
    ...(existing?.muted ? { muted: true } : {}),
    ...(existing?.blockedBy ? { blockedBy: true } : {}),
  };

  return [
    updated,
    ...threads.filter((thread) => thread.guestId !== partner.guestId),
  ].slice(0, MAX_THREADS);
}

// Who a notice from the server is about (somebody who blocked or unblocked the guest).
export function parsePartner(value: unknown): Partner | undefined {
  if (!isRecord(value)) return undefined;

  const { guestId, nickname } = value;

  if (typeof guestId !== "string" || !guestId || typeof nickname !== "string") {
    return undefined;
  }

  return {
    guestId,
    nickname,
    role:
      value.role === "moderator"
        ? "moderator"
        : value.role === "member"
          ? "member"
          : "guest",
    avatar: parseAvatar(value.avatar),
    ...withPicture("picture", value.picture),
    ...withAge(value.age),
  };
}

// Somebody blocked the guest, or took it back. The conversation says so where it is read; one that does not exist yet
// is made, so that the guest can see who it was. Nothing changes if it was already so. With `quiet` (the guest has
// blocked them too) it is only noted, without a message and without making a conversation.
export function setBlockedBy(
  threads: DirectThread[],
  partner: Partner,
  blockedBy: boolean,
  now: string,
  newId: () => string,
  quiet = false,
): DirectThread[] {
  const existing = threads.find((thread) => thread.guestId === partner.guestId);

  if (existing) {
    if ((existing.blockedBy ?? false) === blockedBy) return threads;
  } else if (!blockedBy || quiet) {
    return threads;
  }

  if (quiet && existing) {
    return threads.map((thread) =>
      thread === existing
        ? { ...existing, blockedBy: blockedBy || undefined }
        : thread,
    );
  }

  const status: DirectStatus = {
    kind: "status",
    id: newId(),
    event: blockedBy ? "blockedYou" : "unblockedYou",
    sentAt: now,
  };
  const updated: DirectThread = {
    ...(existing ?? { ...partner, unread: 0 }),
    entries: [...(existing?.entries ?? []), status].slice(
      -MAX_ENTRIES_PER_THREAD,
    ),
    present: existing?.present ?? true,
    ...(blockedBy ? { blockedBy: true } : { blockedBy: undefined }),
  };

  return existing
    ? threads.map((thread) => (thread === existing ? updated : thread))
    : [updated, ...threads].slice(0, MAX_THREADS);
}

// The guest blocked this person: what they did to the guest in return is no longer of interest.
export function dropBlockedByNotices(
  threads: DirectThread[],
  guestId: string,
): DirectThread[] {
  return threads.map((thread) =>
    thread.guestId === guestId &&
    thread.entries.some(
      (entry) =>
        isStatus(entry) &&
        (entry.event === "blockedYou" || entry.event === "unblockedYou"),
    )
      ? {
          ...thread,
          entries: thread.entries.filter(
            (entry) =>
              !isStatus(entry) ||
              (entry.event !== "blockedYou" && entry.event !== "unblockedYou"),
          ),
        }
      : thread,
  );
}

export function markRead(
  threads: DirectThread[],
  guestId: string,
): DirectThread[] {
  return threads.some((thread) => thread.guestId === guestId && thread.unread)
    ? threads.map((thread) =>
        thread.guestId === guestId
          ? { ...thread, unread: 0, pausedPreview: undefined }
          : thread,
      )
    : threads;
}

// The room's people changed. A conversation whose other person left, or came back, says so where it is read. With
// `silent` the list is only noted: it is a different room's, so nobody left. Blocked people are noted the same way.
export function applyPresence(
  threads: DirectThread[],
  presentIds: Set<string>,
  now: string,
  silent: boolean,
  newId: () => string,
  blockedIds: readonly string[] = [],
): DirectThread[] {
  let changed = false;

  const next = threads.map((thread) => {
    const present = presentIds.has(thread.guestId);

    if (present === thread.present) return thread;

    changed = true;

    if (silent || blockedIds.includes(thread.guestId)) {
      return { ...thread, present };
    }

    const status: DirectStatus = {
      kind: "status",
      id: newId(),
      event: present ? "rejoined" : "left",
      sentAt: now,
    };

    return {
      ...thread,
      present,
      entries: [...thread.entries, status].slice(-MAX_ENTRIES_PER_THREAD),
    };
  });

  return changed ? next : threads;
}

// Somebody changed their name, avatar or picture: the conversations with them carry the new ones from now on.
export function refreshPartners(
  threads: DirectThread[],
  members: {
    guestId: string;
    nickname: string;
    avatar?: Avatar;
    picture?: string;
    age?: number;
  }[],
): DirectThread[] {
  let changed = false;

  const next = threads.map((thread) => {
    const member = members.find(
      (candidate) => candidate.guestId === thread.guestId,
    );
    const avatar = member?.avatar ?? PLAIN_AVATAR;
    const picture = parsePicture(member?.picture);

    if (
      !member ||
      (member.nickname === thread.nickname &&
        avatar === thread.avatar &&
        picture === thread.picture &&
        member.age === thread.age)
    ) {
      return thread;
    }

    changed = true;
    const { picture: _old, age: _oldAge, ...rest } = thread;

    return {
      ...rest,
      nickname: member.nickname,
      avatar,
      ...(picture === undefined ? {} : { picture }),
      ...withAge(member.age),
    };
  });

  return changed ? next : threads;
}

// The guest's own connection ended and came back as the same guest (a reload or a dropped connection). The other
// person was told they left and returned, so the conversation says it here too.
export function markReturned(
  threads: DirectThread[],
  now: string,
  newId: () => string,
): DirectThread[] {
  return threads.map((thread) => {
    const statuses: DirectStatus[] = (["left", "rejoined"] as const).map(
      (event) => ({
        kind: "status",
        id: newId(),
        event,
        sentAt: now,
        self: true,
      }),
    );

    return {
      ...thread,
      entries: [...thread.entries, ...statuses].slice(-MAX_ENTRIES_PER_THREAD),
    };
  });
}

// Somebody reacted to a private message, or took the reaction back, as the server passes it on to both people.
export interface DirectReaction {
  messageId: string;
  emoji: string;
  on: boolean;
  byGuestId: string;
  byNickname: string;
  toGuestId: string;
}

export function parseDirectReaction(
  value: unknown,
): DirectReaction | undefined {
  if (!isRecord(value)) return undefined;

  const { messageId, emoji, on, byGuestId, byNickname, toGuestId } = value;

  return typeof messageId === "string" &&
    typeof emoji === "string" &&
    typeof on === "boolean" &&
    typeof byGuestId === "string" &&
    typeof byNickname === "string" &&
    typeof toGuestId === "string"
    ? { messageId, emoji, on, byGuestId, byNickname, toGuestId }
    : undefined;
}

// Puts the reaction on the message it is for, or takes it off. It only counts if the two it is between are the two
// of that message, and not from the message's own author, who cannot react to it.
export function applyDirectReaction(
  threads: DirectThread[],
  update: DirectReaction,
  selfGuestId: string | null,
): DirectThread[] {
  const partnerId =
    update.byGuestId === selfGuestId ? update.toGuestId : update.byGuestId;
  const thread = threads.find((candidate) => candidate.guestId === partnerId);
  const message = thread?.entries.find(
    (entry): entry is DirectMessage =>
      !isStatus(entry) && entry.id === update.messageId,
  );

  if (
    !thread ||
    !message ||
    message.fromGuestId === update.byGuestId ||
    ![message.fromGuestId, message.toGuestId].includes(update.byGuestId) ||
    ![message.fromGuestId, message.toGuestId].includes(update.toGuestId)
  ) {
    return threads;
  }

  const current = message.reactions?.find(
    (reaction) => reaction.emoji === update.emoji,
  );
  const users = (current?.users ?? []).filter(
    (user) => user.guestId !== update.byGuestId,
  );

  if (update.on) {
    users.push({ guestId: update.byGuestId, nickname: update.byNickname });
  }

  // An emoji keeps the place it was first given.
  const reactions = (message.reactions ?? []).flatMap((reaction) =>
    reaction.emoji !== update.emoji
      ? [reaction]
      : users.length
        ? [{ ...reaction, users }]
        : [],
  );

  if (!current && users.length) {
    reactions.push({ emoji: update.emoji, users });
  }

  return threads.map((candidate) =>
    candidate === thread
      ? {
          ...thread,
          entries: thread.entries.map((entry) =>
            entry === message
              ? {
                  ...message,
                  reactions: reactions.length ? reactions : undefined,
                }
              : entry,
          ),
        }
      : candidate,
  );
}

// Somebody was banned: what they wrote to the guest turns into a placeholder. What the guest wrote stays.
export function redactDirect(
  threads: DirectThread[],
  notice: unknown,
): DirectThread[] {
  if (!isRecord(notice) || !Array.isArray(notice.guestIds)) return threads;

  const banned = new Set(
    notice.guestIds.filter(
      (id): id is string => typeof id === "string" && id !== "",
    ),
  );

  if (banned.size === 0) return threads;

  const isBannedAuthor = (entry: DirectEntry) =>
    !isStatus(entry) && !entry.banned && banned.has(entry.fromGuestId);

  return threads.map((thread) =>
    thread.entries.some(isBannedAuthor)
      ? {
          ...thread,
          entries: thread.entries.map((entry) =>
            isBannedAuthor(entry)
              ? { ...(entry as DirectMessage), text: "", banned: true }
              : entry,
          ),
        }
      : thread,
  );
}

function parseEntry(value: unknown): DirectEntry | undefined {
  if (!isRecord(value)) return undefined;

  if (value.kind === "status") {
    const { id, event, sentAt } = value;

    return typeof id === "string" &&
      typeof sentAt === "string" &&
      (event === "left" ||
        event === "rejoined" ||
        event === "blockedYou" ||
        event === "unblockedYou")
      ? {
          kind: "status",
          id,
          event,
          sentAt,
          ...(value.self === true ? { self: true as const } : {}),
        }
      : undefined;
  }

  const message = parseDirectMessage(value);
  const reactions = parseReactions(value.reactions);
  const kept =
    message && reactions.length ? { ...message, reactions } : message;

  // A message that was replaced after a ban stays replaced.
  return kept && value.banned === true
    ? { ...kept, text: "", banned: true }
    : kept;
}

// Conversations kept in the tab to survive a reload. Whatever is not in the shape this expects is left out: stored
// text is not to be trusted any more than text from the network.
export function parseThreads(value: unknown): DirectThread[] {
  if (!Array.isArray(value)) return [];

  const threads: DirectThread[] = [];

  for (const raw of value) {
    if (!isRecord(raw)) continue;

    const { guestId, nickname, entries, unread, present } = raw;

    if (
      typeof guestId !== "string" ||
      !guestId ||
      typeof nickname !== "string" ||
      !Array.isArray(entries)
    ) {
      continue;
    }

    const parsedEntries = entries
      .flatMap((entry) => {
        const parsed = parseEntry(entry);
        return parsed ? [parsed] : [];
      })
      .slice(-MAX_ENTRIES_PER_THREAD);
    const parsedUnread =
      typeof unread === "number" && Number.isFinite(unread) && unread > 0
        ? Math.min(SIDEBAR_UNREAD_EXACT_LIMIT + 1, Math.floor(unread))
        : 0;
    const storedPreview = raw.pausedPreview;
    const fallbackPreview = parsedEntries
      .slice()
      .reverse()
      .find((entry) => !isStatus(entry));
    const pausedPreview =
      storedPreview === null
        ? null
        : isRecord(storedPreview) &&
            typeof storedPreview.id === "string" &&
            storedPreview.id.length > 0 &&
            typeof storedPreview.sentAt === "string" &&
            Number.isFinite(Date.parse(storedPreview.sentAt))
          ? { id: storedPreview.id, sentAt: storedPreview.sentAt }
          : fallbackPreview
            ? { id: fallbackPreview.id, sentAt: fallbackPreview.sentAt }
            : null;
    threads.push({
      guestId,
      nickname,
      role: raw.role === "moderator" ? "moderator" : "guest",
      avatar: parseAvatar(raw.avatar),
      ...withPicture("picture", raw.picture),
      ...withAge(raw.age),
      entries: parsedEntries,
      ...(raw.blockedBy === true ? { blockedBy: true } : {}),
      unread: parsedUnread,
      ...(parsedUnread > SIDEBAR_UNREAD_EXACT_LIMIT ? { pausedPreview } : {}),
      present: typeof present === "boolean" ? present : true,
      ...(raw.muted === true ? { muted: true } : {}),
      ...(raw.hidden === true ? { hidden: true } : {}),
    });
  }

  return threads.slice(0, MAX_THREADS);
}

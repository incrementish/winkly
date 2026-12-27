import crypto from "node:crypto";

import {
  MEMBER_INTRODUCTION_QUOTA,
  MEMBER_INTRODUCTION_WINDOW_MS,
  MEMBER_DECLINED_RETRY_MS,
  MEMBER_REACTION_KINDS,
  SIDEBAR_UNREAD_EXACT_LIMIT,
  appendMemberEvent,
  memberEventsFor,
  latestMemberEvent,
  type MemberCommand,
  type MemberProfile,
  type MemberReply,
  type MemberConversationEvent,
  type StoredMemberConversationEvent,
} from "../../../shared/memberProtocol.mjs";
import { redis } from "./redis.js";
import { messageExpiresAt } from "../../../shared/messageRetention.mjs";
import { hasResume } from "./resume.js";

// Private conversations with a guest in them. They follow the member inbox's rules (an introduction, acceptance before
// more is sent, blocks, reports, reactions, expiry), but a guest has no account to keep them in, so they live in Redis
// and go with the session instead of in the admin's database. Everybody is named by their public id: a guest's, or a
// member's tag.

export class ContactError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export interface PartyInfo {
  nickname: string;
  avatar: string | null;
  picture: string | null;
  age: number | null;
  bio: string;
  interests: string[];
  languages: string[];
  cityRegion: string;
  country?: string;
  openTo?: string[];
  interestedIn?: string[];
  sexualInterests?: string[];
}

export interface ContactDirectory {
  // Who somebody is shown as; undefined when nobody by that id is known.
  party(id: string): Promise<PartyInfo | undefined>;
}

interface StoredMessage {
  key: string;
  text: string;
  sender: string;
  sentAt: number;
  expiresAt: number | null;
  readAt?: number;
  reactions: string[];
  retentionVersion?: 1;
}

interface StoredReport {
  key: string;
  reporter: string;
  sender: string;
  reason: Extract<MemberCommand, { action: "report" }>["reason"];
  note: string | null;
  reportedAt: number;
  text?: string;
  sentAt?: number;
}

interface Contact {
  a: string;
  b: string;
  initiator: string;
  state: "pending" | "accepted" | "declined";
  introduction: string | null;
  introducedAt: number | null;
  acceptedAt?: number;
  declinedAt?: number;
  introductionExpiresAt: number | null;
  introductionReadAt?: number;
  introductionRetentionVersion?: 1;
  // The emoji the recipient gave the introduction.
  introductionReactions?: string[];
  blockedBy: string[];
  hiddenFrom?: string[];
  messageActivityAt?: number;
  updatedAt: number;
  messages: StoredMessage[];
  reports: StoredReport[];
  events?: StoredMemberConversationEvent[];
  pausedSidebar?: Record<string, { key: string; sentAt: number }>;
}

const TTL_SECONDS = 2 * 24 * 60 * 60;
const PAGE = 25;
const MESSAGE_PAGE = 50;
const MAX_CONTACTS = 300;
const MAX_STORED_MESSAGES = 500;
const MAX_FAVORITES = 200;
const RETENTION_CUTOFF_KEY = "chatter:gc:retention:cutoff";
const GUEST_ID =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
let retentionCutoff: Promise<number> | undefined;

const pairOf = (x: string, y: string) => (x < y ? [x, y] : [y, x]);
const contactKey = (x: string, y: string) =>
  `chatter:gc:c:${pairOf(x, y).join("|")}`;
const indexKey = (id: string) => `chatter:gc:i:${id}`;
const favoritesKey = (id: string) => `chatter:gc:f:${id}`;
const introductionsKey = (id: string) => `chatter:gc:q:${id}`;
const sendsKey = (id: string) => `chatter:gc:r:${id}`;
const iso = (time: number) => new Date(time).toISOString();
const unavailable = () => new ContactError("member_contact_unavailable", 409);
const blocked = (contact: Contact) => contact.blockedBy.length > 0;
// Block-only records have no real introduction.
const blockOnly = (contact: Contact) => contact.introducedAt === null;
const otherOf = (contact: Contact, actor: string) =>
  contact.a === actor ? contact.b : contact.a;
const introductionKey = (contact: Contact) =>
  `intro-${contact.introducedAt ?? 0}`;

const RELEASE = `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0`;

async function withLock<T>(pair: string, run: () => Promise<T>): Promise<T> {
  const key = `chatter:gc:l:${pair}`;
  const token = crypto.randomUUID();
  for (let attempt = 0; attempt < 50; attempt++) {
    if ((await redis.set(key, token, "PX", 5000, "NX")) === "OK") {
      try {
        return await run();
      } finally {
        await redis.eval(RELEASE, 1, key, token);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new ContactError("unavailable", 503);
}

async function load(
  x: string,
  y: string,
  allowExpiredSession = false,
): Promise<Contact | undefined> {
  const guests = [x, y].filter((id) => GUEST_ID.test(id));
  if (
    !allowExpiredSession &&
    (await Promise.all(guests.map(hasResume))).some((active) => !active)
  )
    return undefined;
  const raw = await redis.get(contactKey(x, y));
  if (!raw) return undefined;
  const contact = JSON.parse(raw) as Contact;
  const cutoff = await ensureRetentionCutoff();
  for (const message of contact.messages) {
    if (message.retentionVersion === undefined) {
      if (message.expiresAt !== null && message.expiresAt > cutoff)
        message.expiresAt = null;
      message.retentionVersion = 1;
    }
  }
  if (contact.introductionRetentionVersion === undefined) {
    if (
      contact.introductionExpiresAt !== null &&
      contact.introductionExpiresAt > cutoff
    )
      contact.introductionExpiresAt = null;
    contact.introductionRetentionVersion = 1;
  }
  return contact;
}

export function ensureRetentionCutoff(): Promise<number> {
  if (!retentionCutoff) {
    retentionCutoff = (async () => {
      await redis.set(RETENTION_CUTOFF_KEY, String(Date.now()), "NX");
      const raw = await redis.get(RETENTION_CUTOFF_KEY);
      const value = Number(raw);
      if (raw === null || !Number.isFinite(value))
        throw new Error("Missing guest retention migration cutoff");
      return value;
    })().catch((error) => {
      retentionCutoff = undefined;
      throw error;
    });
  }
  return retentionCutoff;
}

export async function refreshGuestContactTtl(guestId: string): Promise<void> {
  if (!GUEST_ID.test(guestId)) return;
  const others = await redis.zrevrange(indexKey(guestId), 0, MAX_CONTACTS - 1);
  const batch = redis.multi().expire(indexKey(guestId), TTL_SECONDS);
  const activeOthers: string[] = [];
  for (const other of others) {
    if (GUEST_ID.test(other) && !(await hasResume(other))) {
      batch.zrem(indexKey(guestId), other).zrem(indexKey(other), guestId);
      continue;
    }
    activeOthers.push(other);
    batch
      .expire(contactKey(guestId, other), TTL_SECONDS)
      .expire(indexKey(other), TTL_SECONDS);
  }
  const result = await batch.exec();
  if (!result || result.some(([error]) => error)) {
    throw new Error("Could not refresh guest contact expiry");
  }
  for (const other of activeOthers) {
    await withLock(pairOf(guestId, other).join("|"), async () => {
      const contact = await load(guestId, other);
      if (!contact) return;
      const now = Date.now();
      const messages = liveMessages(contact, now);
      const expiredIntroduction =
        contact.introduction !== null &&
        contact.introductionExpiresAt !== null &&
        contact.introductionExpiresAt <= now;
      if (messages.length === contact.messages.length && !expiredIntroduction)
        return;
      contact.messages = messages;
      if (expiredIntroduction) contact.introduction = null;
      await redis.set(
        contactKey(guestId, other),
        JSON.stringify(contact),
        "KEEPTTL",
        "XX",
      );
    });
  }
}

async function save(contact: Contact, now: number): Promise<void> {
  contact.updatedAt = now;
  contact.messages = contact.messages.slice(-MAX_STORED_MESSAGES);
  await redis
    .multi()
    .set(
      contactKey(contact.a, contact.b),
      JSON.stringify(contact),
      "EX",
      TTL_SECONDS,
    )
    .zadd(indexKey(contact.a), now, contact.b)
    .zadd(indexKey(contact.b), now, contact.a)
    .expire(indexKey(contact.a), TTL_SECONDS)
    .expire(indexKey(contact.b), TTL_SECONDS)
    .exec();
}

async function savePausedSidebar(contact: Contact): Promise<void> {
  const saved = await redis.set(
    contactKey(contact.a, contact.b),
    JSON.stringify(contact),
    "KEEPTTL",
    "XX",
  );
  if (saved !== "OK") throw new Error("Could not save paused sidebar state");
}

function clearPausedSidebar(contact: Contact, actor: string): boolean {
  if (!contact.pausedSidebar?.[actor]) return false;
  delete contact.pausedSidebar[actor];
  if (!Object.keys(contact.pausedSidebar).length) delete contact.pausedSidebar;
  return true;
}

async function contactsOf(actor: string): Promise<Contact[]> {
  const others = await redis.zrevrange(indexKey(actor), 0, MAX_CONTACTS - 1);
  const loaded = await Promise.all(others.map((other) => load(actor, other)));
  return loaded.filter((value): value is Contact => value !== undefined);
}

const liveMessages = (contact: Contact, now: number) =>
  contact.messages.filter(
    (message) => message.expiresAt === null || message.expiresAt > now,
  );
const liveIntroduction = (contact: Contact, now: number) =>
  Boolean(contact.introduction) &&
  (contact.introductionExpiresAt === null ||
    contact.introductionExpiresAt > now);
const unreadMessages = (
  contact: Contact,
  actor: string,
  now: number,
  limit = Infinity,
) => {
  const messages: StoredMessage[] = [];
  for (const message of contact.messages) {
    if (
      message.sender !== actor &&
      message.readAt === undefined &&
      (message.expiresAt === null || message.expiresAt > now)
    ) {
      messages.push(message);
      if (messages.length >= limit) break;
    }
  }
  return messages;
};
const messageActivity = (contact: Contact) =>
  contact.messageActivityAt ??
  Math.max(
    contact.introducedAt ?? 0,
    ...contact.messages.map((message) => message.sentAt),
  );

function introductionOf(contact: Contact, actor: string) {
  return {
    key: introductionKey(contact),
    text: contact.introduction ?? "",
    own: contact.initiator === actor,
    sentAt: iso(contact.introducedAt ?? contact.updatedAt),
    expiresAt: contact.introductionExpiresAt
      ? iso(contact.introductionExpiresAt)
      : null,
    reactions: (contact.introductionReactions ?? []).slice(
      0,
      MEMBER_REACTION_KINDS,
    ),
  };
}

export async function guestContactAction(
  actor: string,
  command: MemberCommand,
  directory: ContactDirectory,
): Promise<MemberReply> {
  const targetOf = () => {
    if (!("target" in command) || typeof command.target !== "string")
      return actor;
    return command.target === "self" ? actor : command.target;
  };
  const target = targetOf();
  if (
    command.action !== "message-reports" &&
    GUEST_ID.test(target) &&
    !(await hasResume(target))
  )
    throw new ContactError("member_not_found", 404);
  if (target === actor || !("target" in command))
    return perform(actor, target, command, directory);
  return withLock(pairOf(actor, target).join("|"), () =>
    perform(actor, target, command, directory),
  );
}

async function perform(
  actor: string,
  target: string,
  command: MemberCommand,
  directory: ContactDirectory,
): Promise<MemberReply> {
  const now = Date.now();
  const ok: MemberReply = { kind: "ok", now };
  const contact =
    target === actor
      ? undefined
      : await load(actor, target, command.action === "message-reports");
  const retryAt = (value: Contact) =>
    (value.declinedAt ?? value.updatedAt) + MEMBER_DECLINED_RETRY_MS;
  const canRetry = (value: Contact) =>
    value.state === "declined" &&
    value.initiator === actor &&
    !blocked(value) &&
    retryAt(value) <= now;
  const ownMessageReports = () =>
    (contact?.reports ?? []).flatMap((report) => {
      if (report.reporter !== actor) return [];
      const message = contact?.messages.find(
        (value) => value.key === report.key,
      );
      const text = report.text ?? message?.text;
      const sentAt = report.sentAt ?? message?.sentAt;
      return [
        {
          key: report.key,
          text: text ?? null,
          sentAt: sentAt === undefined ? null : iso(sentAt),
          reason: report.reason,
          note: report.note,
          reportedAt: iso(report.reportedAt),
        },
      ];
    });
  const favoritable = (other: string) =>
    other !== actor && other.startsWith("m-");

  const profile = async (
    id: string,
    known = id === actor ? undefined : contact,
  ): Promise<MemberProfile> => {
    const info = await directory.party(id);
    if (!info) throw new ContactError("member_not_found", 404);
    const value = id === actor ? undefined : (known ?? (await load(actor, id)));
    return {
      id,
      nickname: info.nickname,
      avatar: info.avatar,
      picture: info.picture,
      age: info.age,
      bio: info.bio,
      interests: info.interests,
      languages: info.languages,
      cityRegion: info.cityRegion,
      country: info.country ?? "",
      openTo: info.openTo ?? [],
      interestedIn: info.interestedIn ?? [],
      sexualInterests: info.sexualInterests ?? [],
      owner: id === actor,
      blocked: Boolean(value?.blockedBy.includes(actor)),
      favorite:
        id !== actor && (await redis.zscore(favoritesKey(actor), id)) !== null,
      favoritable: favoritable(id),
      canReopen: Boolean(
        value?.state === "declined" &&
        !blockOnly(value) &&
        value.initiator !== actor &&
        !blocked(value),
      ),
      pendingIntroduction:
        value?.state === "pending" &&
        !blockOnly(value) &&
        value.initiator === actor &&
        liveIntroduction(value, now) &&
        !blocked(value)
          ? value.introduction
          : null,
      contact:
        value && blocked(value)
          ? "unavailable"
          : !value || blockOnly(value) || canRetry(value)
            ? "none"
            : value.state === "accepted"
              ? "accepted"
              : value.state === "pending" &&
                  value.initiator !== actor &&
                  liveIntroduction(value, now)
                ? "incoming"
                : "unavailable",
    };
  };
  const requireContact = () => {
    if (!contact || blockOnly(contact)) throw unavailable();
    return contact;
  };
  const setBlocked = async (
    value: Contact,
    on: boolean,
    event: MemberConversationEvent["event"] = on ? "blocked" : "unblocked",
  ) => {
    if (
      value.blockedBy.includes(actor) !== on ||
      (event === "reported" &&
        memberEventsFor(value.events, actor, now)
          .reverse()
          .find((entry) => entry.own)?.event !== event)
    )
      value.events = appendMemberEvent(value.events, actor, event, now);
    value.blockedBy = on
      ? [...new Set([...value.blockedBy, actor])]
      : value.blockedBy.filter((id) => id !== actor);
    if (on && value.state === "pending") {
      value.state = "declined";
      value.introduction = null;
    }
    await save(value, now);
    if (on) await redis.zrem(favoritesKey(actor), target);
  };
  const newContact = (initiator: string): Contact => ({
    a: pairOf(actor, target)[0]!,
    b: pairOf(actor, target)[1]!,
    initiator,
    state: "declined",
    introduction: null,
    introducedAt: null,
    introductionExpiresAt: null,
    blockedBy: [],
    updatedAt: now,
    messages: [],
    reports: [],
  });

  switch (command.action) {
    case "message-reports":
      return {
        kind: "message-reports",
        reports: ownMessageReports().filter((report) =>
          command.keys.includes(report.key),
        ),
        now,
      };
    case "profile":
      return {
        kind: "profile",
        profile: await profile(target),
        reports: ownMessageReports(),
        now,
      };
    case "unread": {
      let count = 0;
      for (const value of await contactsOf(actor)) {
        if (blocked(value) || blockOnly(value)) continue;
        if (
          value.state === "pending" &&
          value.initiator !== actor &&
          value.introductionReadAt === undefined &&
          liveIntroduction(value, now)
        )
          count++;
        if (value.state === "accepted")
          count += unreadMessages(value, actor, now).length;
      }
      return { kind: "unread", count, now };
    }
    case "save-profile":
    case "save-gallery":
      throw new ContactError("forbidden", 403);
    case "gallery":
      return { kind: "gallery", revision: null, images: [], now };
    case "prune":
      throw new ContactError("forbidden", 403);
    case "introduction": {
      if (
        actor === target ||
        (contact &&
          (blocked(contact) || (!blockOnly(contact) && !canRetry(contact))))
      )
        throw unavailable();
      await profile(target);
      await redis.zremrangebyscore(
        introductionsKey(actor),
        0,
        now - MEMBER_INTRODUCTION_WINDOW_MS,
      );
      if (
        (await redis.zcard(introductionsKey(actor))) >=
        MEMBER_INTRODUCTION_QUOTA
      )
        throw new ContactError("member_introduction_limit", 429);
      const value = contact ?? newContact(actor);
      delete value.pausedSidebar;
      value.initiator = actor;
      value.state = "pending";
      value.introduction = command.text;
      value.introducedAt = now;
      delete value.introductionReadAt;
      delete value.acceptedAt;
      delete value.declinedAt;
      value.introductionReactions = [];
      value.messageActivityAt = now;
      value.hiddenFrom = [];
      value.introductionExpiresAt = messageExpiresAt(
        command.retention ?? "never",
        now,
      );
      value.introductionRetentionVersion = 1;
      await save(value, now);
      await redis
        .multi()
        .zadd(introductionsKey(actor), now, crypto.randomUUID())
        .expire(introductionsKey(actor), TTL_SECONDS)
        .exec();
      return ok;
    }
    case "accept":
    case "decline":
    case "reopen": {
      const value = requireContact();
      if (
        value.initiator === actor ||
        blocked(value) ||
        (command.action !== "reopen" && !liveIntroduction(value, now)) ||
        (command.action === "reopen"
          ? value.state !== "declined"
          : value.state !== "pending")
      )
        throw unavailable();
      if (command.action === "decline") {
        value.state = "declined";
        value.declinedAt = now;
        value.events = appendMemberEvent(value.events, actor, "declined", now);
      } else {
        value.state = "accepted";
        value.acceptedAt = now;
        if (
          command.action === "reopen" &&
          value.declinedAt !== undefined &&
          !memberEventsFor(value.events, actor, now).some(
            (event) =>
              event.event === "declined" &&
              event.sentAt === iso(value.declinedAt!),
          )
        )
          value.events = appendMemberEvent(
            value.events,
            actor,
            "declined",
            value.declinedAt,
          );
        delete value.declinedAt;
      }
      await save(value, now);
      return ok;
    }
    case "block":
    case "unblock":
    case "report-person":
    case "withdraw-person-report": {
      if (actor === target)
        throw new ContactError("invalid_member_target", 400);
      if (command.action === "unblock" && ownMessageReports().length)
        throw new ContactError("person_report_active", 409);
      const on =
        command.action === "block" || command.action === "report-person";
      const event =
        command.action === "report-person"
          ? "reported"
          : command.action === "withdraw-person-report"
            ? "report-withdrawn"
            : on
              ? "blocked"
              : "unblocked";
      if (on) await profile(target);
      if (!contact) {
        if (on) {
          const value = newContact(target);
          await setBlocked(value, true, event);
        }
      } else {
        if (command.action === "withdraw-person-report") {
          contact.reports = contact.reports.filter(
            (report) => report.reporter !== actor,
          );
          await save(contact, now);
        }
        await setBlocked(contact, on, event);
      }
      return ok;
    }
    case "favorite":
    case "unfavorite": {
      if (actor === target)
        throw new ContactError("invalid_member_target", 400);
      await profile(target);
      if (command.action === "favorite") {
        if (
          !favoritable(target) ||
          (contact && blocked(contact)) ||
          ownMessageReports().length
        )
          throw unavailable();
        await redis
          .multi()
          .zadd(favoritesKey(actor), "NX", now, target)
          .zremrangebyrank(favoritesKey(actor), 0, -MAX_FAVORITES - 1)
          .expire(favoritesKey(actor), TTL_SECONDS)
          .exec();
      } else await redis.zrem(favoritesKey(actor), target);
      return ok;
    }
    case "favorites": {
      const start = (command.page - 1) * PAGE;
      const ids = await redis.zrevrange(
        favoritesKey(actor),
        start,
        start + PAGE,
      );
      const people: MemberProfile[] = [];
      for (const id of ids.slice(0, PAGE)) {
        try {
          people.push(await profile(id, await load(actor, id)));
        } catch (error) {
          if (!(error instanceof ContactError)) throw error;
        }
      }
      return { kind: "favorites", people, nextPage: ids.length > PAGE, now };
    }
    case "inbox": {
      const visible = (await contactsOf(actor)).filter(
        (value) =>
          !blocked(value) &&
          !blockOnly(value) &&
          (value.state === "accepted" ||
            (value.state === "pending" &&
              value.initiator !== actor &&
              liveIntroduction(value, now))),
      );
      const start = (command.page - 1) * PAGE;
      const shown = visible.slice(start, start + PAGE);
      const requests = [];
      const conversations = [];
      for (const value of shown) {
        const id = otherOf(value, actor);
        try {
          const person = await profile(id, value);
          if (value.state === "pending")
            requests.push({
              profile: person,
              message: introductionOf(value, actor),
            });
          else
            conversations.push({
              ...person,
              unread: unreadMessages(value, actor, now).length,
            });
        } catch (error) {
          if (!(error instanceof ContactError)) throw error;
        }
      }
      return {
        kind: "inbox",
        requests,
        conversations,
        nextPage: visible.length > start + PAGE,
        now,
      };
    }
    case "private-chats": {
      const visible = (await contactsOf(actor)).filter(
        (value) =>
          !blocked(value) &&
          !blockOnly(value) &&
          value.state !== "declined" &&
          (value.state !== "pending" || liveIntroduction(value, now)) &&
          !value.hiddenFrom?.includes(actor),
      );
      visible.sort((a, b) => messageActivity(b) - messageActivity(a));
      const start = (command.page - 1) * PAGE;
      const chats: Extract<MemberReply, { kind: "private-chats" }>["chats"] =
        [];
      for (const listed of visible.slice(start, start + PAGE)) {
        try {
          let value = listed;
          const pause = command.cappedUnread && command.pauseSaturatedPreviews;
          let paused = pause ? value.pausedSidebar?.[actor] : undefined;
          let unread =
            value.state === "pending"
              ? Number(
                  value.initiator !== actor &&
                    value.introductionReadAt === undefined,
                )
              : paused
                ? SIDEBAR_UNREAD_EXACT_LIMIT + 1
                : unreadMessages(
                    value,
                    actor,
                    now,
                    command.cappedUnread
                      ? SIDEBAR_UNREAD_EXACT_LIMIT + 1
                      : undefined,
                  );
          if (
            pause &&
            !paused &&
            Array.isArray(unread) &&
            unread.length === SIDEBAR_UNREAD_EXACT_LIMIT + 1
          ) {
            const other = otherOf(value, actor);
            const refreshed = await withLock(
              pairOf(actor, other).join("|"),
              async () => {
                const current = await load(actor, other);
                if (
                  !current ||
                  blocked(current) ||
                  blockOnly(current) ||
                  current.state !== "accepted" ||
                  current.hiddenFrom?.includes(actor)
                )
                  return undefined;
                const existing = current.pausedSidebar?.[actor];
                if (existing)
                  return {
                    contact: current,
                    unread: SIDEBAR_UNREAD_EXACT_LIMIT + 1,
                  };
                const messages = unreadMessages(
                  current,
                  actor,
                  now,
                  SIDEBAR_UNREAD_EXACT_LIMIT + 1,
                );
                const sixth = messages[SIDEBAR_UNREAD_EXACT_LIMIT];
                if (sixth) {
                  current.pausedSidebar ??= {};
                  current.pausedSidebar[actor] = {
                    key: sixth.key,
                    sentAt: sixth.sentAt,
                  };
                  await savePausedSidebar(current);
                }
                return { contact: current, unread: messages };
              },
            );
            if (!refreshed) continue;
            value = refreshed.contact;
            unread = refreshed.unread;
            paused = value.pausedSidebar?.[actor];
          }
          const pausedPreview = paused
            ? value.messages.find(
                (message) =>
                  message.key === paused.key &&
                  (message.expiresAt === null || message.expiresAt > now),
              )
            : undefined;
          const intro = liveIntroduction(value, now)
            ? introductionOf(value, actor)
            : undefined;
          const latest = paused
            ? pausedPreview
            : liveMessages(value, now).reduce<StoredMessage | undefined>(
                (previous, message) =>
                  !previous || message.sentAt >= previous.sentAt
                    ? message
                    : previous,
                undefined,
              );
          const lastMessage =
            latest &&
            (pausedPreview ||
              !intro ||
              latest.sentAt >= Date.parse(intro.sentAt))
              ? {
                  text: latest.text,
                  own: latest.sender === actor,
                  sentAt: iso(latest.sentAt),
                  expiresAt:
                    latest.expiresAt === null ? null : iso(latest.expiresAt),
                }
              : intro && !paused
                ? { ...intro, introduction: true }
                : undefined;
          const lastEvent = latestMemberEvent(
            value.events,
            actor,
            now,
            value.state === "accepted" && value.acceptedAt !== undefined
              ? {
                  own: value.initiator !== actor,
                  sentAt: iso(value.acceptedAt),
                }
              : undefined,
          );
          chats.push({
            profile: await profile(otherOf(value, actor), value),
            activityAt: iso(paused?.sentAt ?? messageActivity(value)),
            unread: Array.isArray(unread) ? unread.length : unread,
            ...(lastMessage ? { lastMessage } : {}),
            ...(lastEvent ? { lastEvent } : {}),
          });
        } catch (error) {
          if (!(error instanceof ContactError) || error.status !== 404)
            throw error;
        }
      }
      return {
        kind: "private-chats",
        chats,
        nextPage: visible.length > start + PAGE,
        now,
      };
    }
    case "hide-chat": {
      const value = requireContact();
      clearPausedSidebar(value, actor);
      value.hiddenFrom = [...new Set([...(value.hiddenFrom ?? []), actor])];
      await save(value, now);
      return ok;
    }
    case "blocked": {
      const mine = (await contactsOf(actor)).filter((value) =>
        value.blockedBy.includes(actor),
      );
      const start = (command.page - 1) * PAGE;
      const people = [];
      for (const value of mine.slice(start, start + PAGE)) {
        const id = otherOf(value, actor);
        try {
          const report = value.reports
            .filter((entry) => entry.reporter === actor && entry.sender === id)
            .at(-1);
          const paused = value.pausedSidebar?.[actor];
          const intro =
            !value.hiddenFrom?.includes(actor) &&
            !paused &&
            !blockOnly(value) &&
            liveIntroduction(value, now)
              ? introductionOf(value, actor)
              : undefined;
          const latest =
            !value.hiddenFrom?.includes(actor) && value.state === "accepted"
              ? paused
                ? liveMessages(value, now).find(
                    (message) => message.key === paused.key,
                  )
                : liveMessages(value, now).reduce<StoredMessage | undefined>(
                    (previous, message) =>
                      !previous || message.sentAt >= previous.sentAt
                        ? message
                        : previous,
                    undefined,
                  )
              : undefined;
          const lastMessage =
            latest && (!intro || latest.sentAt >= Date.parse(intro.sentAt))
              ? {
                  text: latest.text,
                  own: latest.sender === actor,
                  sentAt: iso(latest.sentAt),
                  expiresAt:
                    latest.expiresAt === null ? null : iso(latest.expiresAt),
                }
              : intro;
          const lastEvent = latestMemberEvent(
            value.events,
            actor,
            now,
            value.state === "accepted" && value.acceptedAt !== undefined
              ? {
                  own: value.initiator !== actor,
                  sentAt: iso(value.acceptedAt),
                }
              : undefined,
          );
          people.push({
            profile: await profile(id, value),
            ...(lastMessage ? { lastMessage } : {}),
            ...(lastEvent ? { lastEvent } : {}),
            report: report
              ? {
                  reason: report.reason,
                  note: report.note,
                  reportedAt: iso(report.reportedAt),
                }
              : null,
          });
        } catch (error) {
          if (!(error instanceof ContactError)) throw error;
        }
      }
      return {
        kind: "blocked",
        people,
        nextPage: mine.length > start + PAGE,
        now,
      } as MemberReply;
    }
    case "conversation": {
      if (target === actor) throw unavailable();
      if (contact && clearPausedSidebar(contact, actor))
        await savePausedSidebar(contact);
      const status = {
        events: memberEventsFor(contact?.events, actor, now),
        blockedBy: Boolean(contact?.blockedBy.some((id) => id !== actor)),
        reports: ownMessageReports(),
        ...(command.page === 1 &&
        contact?.introducedAt != null &&
        (contact.state === "pending" ||
          contact.state === "accepted" ||
          contact.state === "declined")
          ? {
              request: {
                own: contact.initiator === actor,
                sentAt: iso(contact.introducedAt),
                messageKey: liveIntroduction(contact, now)
                  ? introductionKey(contact)
                  : null,
                acceptedAt:
                  contact.acceptedAt == null ? null : iso(contact.acceptedAt),
                ...(contact.state === "declined" && contact.initiator !== actor
                  ? { declinedAt: iso(contact.declinedAt ?? contact.updatedAt) }
                  : {}),
                ...(contact.state === "declined" && contact.initiator === actor
                  ? { retryAt: iso(retryAt(contact)) }
                  : {}),
              },
            }
          : {}),
      };
      if (!contact || blockOnly(contact) || contact.state !== "accepted") {
        return {
          kind: "conversation",
          ...status,
          profile: await profile(target),
          messages:
            command.page === 1 &&
            (contact?.state === "pending" || contact?.state === "declined") &&
            !blockOnly(contact) &&
            liveIntroduction(contact, now)
              ? [introductionOf(contact, actor)]
              : [],
          nextPage: false,
          now,
        };
      }
      const messages = liveMessages(contact, now).sort(
        (x, y) => y.sentAt - x.sentAt,
      );
      const start = (command.page - 1) * MESSAGE_PAGE;
      const intro =
        command.page === 1 && liveIntroduction(contact, now)
          ? [introductionOf(contact, actor)]
          : [];
      return {
        kind: "conversation",
        ...status,
        profile: await profile(target),
        messages: [
          ...intro,
          ...messages.slice(start, start + MESSAGE_PAGE).map((message) => ({
            key: message.key,
            text: message.text,
            own: message.sender === actor,
            sentAt: iso(message.sentAt),
            expiresAt:
              message.expiresAt === null ? null : iso(message.expiresAt),
            reactions: message.reactions.slice(0, MEMBER_REACTION_KINDS),
          })),
        ].sort((x, y) => Date.parse(x.sentAt) - Date.parse(y.sentAt)),
        nextPage: messages.length > start + MESSAGE_PAGE,
        now,
      };
    }
    case "send": {
      const value = requireContact();
      if (value.state !== "accepted" || blocked(value)) throw unavailable();
      const previous = value.messages.find(
        (message) => message.key === command.key,
      );
      if (previous) {
        if (previous.sender !== actor || previous.text !== command.text)
          throw unavailable();
        return ok;
      }
      await redis.zremrangebyscore(sendsKey(actor), 0, now - 5000);
      if ((await redis.zcard(sendsKey(actor))) >= 5)
        throw new ContactError("member_message_limit", 429);
      value.messages.push({
        key: command.key,
        text: command.text,
        sender: actor,
        sentAt: now,
        expiresAt: messageExpiresAt(command.retention ?? "never", now),
        reactions: [],
        retentionVersion: 1,
      });
      value.messageActivityAt = now;
      value.hiddenFrom = [];
      await save(value, now);
      await redis
        .multi()
        .zadd(sendsKey(actor), now, command.key)
        .expire(sendsKey(actor), 60)
        .exec();
      return ok;
    }
    case "react": {
      const value = requireContact();
      if (value.state !== "accepted" || blocked(value)) throw unavailable();
      // Only the recipient reacts, as in the rooms.
      if (command.key === introductionKey(value)) {
        if (value.initiator === actor || !liveIntroduction(value, now))
          throw unavailable();
        const current = value.introductionReactions ?? [];
        if (
          !current.includes(command.emoji) &&
          current.length >= MEMBER_REACTION_KINDS
        )
          throw new ContactError("invalid_member_request", 400);
        value.introductionReactions = current.includes(command.emoji)
          ? current.filter((emoji) => emoji !== command.emoji)
          : [...current, command.emoji];
        await save(value, now);
        return ok;
      }
      const message = liveMessages(value, now).find(
        (entry) => entry.key === command.key && entry.sender !== actor,
      );
      if (!message) throw unavailable();
      if (
        !message.reactions.includes(command.emoji) &&
        message.reactions.length >= MEMBER_REACTION_KINDS
      )
        throw new ContactError("invalid_member_request", 400);
      message.reactions = message.reactions.includes(command.emoji)
        ? message.reactions.filter((emoji) => emoji !== command.emoji)
        : [...message.reactions, command.emoji];
      await save(value, now);
      return ok;
    }
    case "read": {
      const value = requireContact();
      if (
        value.state === "pending" &&
        !blocked(value) &&
        value.initiator !== actor
      ) {
        if (!liveIntroduction(value, now)) throw unavailable();
        if (
          value.introductionReadAt === undefined &&
          command.keys.includes(introductionKey(value))
        ) {
          value.introductionReadAt = now;
          await save(value, now);
        }
        return ok;
      }
      if (value.state !== "accepted" || blocked(value)) throw unavailable();
      const paused = clearPausedSidebar(value, actor);
      let changed = false;
      for (const message of liveMessages(value, now)) {
        if (
          command.keys.includes(message.key) &&
          message.sender !== actor &&
          message.readAt === undefined
        ) {
          message.readAt = now;
          changed = true;
        }
      }
      if (changed) await save(value, now);
      else if (paused) await savePausedSidebar(value);
      return ok;
    }
    case "report": {
      const value = requireContact();
      const existing = value.reports.find(
        (entry) => entry.key === command.key && entry.reporter === actor,
      );
      if (existing) {
        if (existing.sender !== target) throw unavailable();
        await setBlocked(value, true, "reported");
        return ok;
      }
      const intro = introductionOf(value, actor);
      const message = liveMessages(value, now).find(
        (message) => message.key === command.key && message.sender !== actor,
      );
      const evidence =
        command.key === intro.key
          ? !intro.own &&
            intro.text &&
            (!value.introductionExpiresAt || value.introductionExpiresAt > now)
            ? {
                sender: value.initiator,
                text: intro.text,
                sentAt: Date.parse(intro.sentAt),
              }
            : undefined
          : message;
      if (!evidence) throw unavailable();
      value.reports.push({
        key: command.key,
        reporter: actor,
        sender: evidence.sender,
        reason: command.reason,
        note: command.note || null,
        reportedAt: now,
        text: evidence.text,
        sentAt: evidence.sentAt,
      });
      await setBlocked(value, true, "reported");
      return ok;
    }
    case "person-reports": {
      const reports: Extract<
        MemberReply,
        { kind: "person-reports" }
      >["reports"] = [];
      for (const value of await contactsOf(actor)) {
        const target = otherOf(value, actor);
        const own = value.reports.filter(
          (report) => report.reporter === actor && report.sender === target,
        );
        if (!own.length) continue;
        const person = await profile(target, value);
        for (const report of own) {
          const message = value.messages.find(
            (message) =>
              message.key === report.key && message.sender === target,
          );
          reports.push({
            target,
            nickname: person.nickname,
            reason: report.reason,
            note: report.note,
            reportedAt: iso(report.reportedAt),
            legacy: true,
            messages: [
              {
                kind: "private",
                key: report.key,
                text: report.text ?? message?.text ?? null,
                sentAt:
                  report.sentAt !== undefined
                    ? iso(report.sentAt)
                    : message
                      ? iso(message.sentAt)
                      : null,
              },
            ],
          });
        }
      }
      reports.sort(
        (a, b) => Date.parse(b.reportedAt) - Date.parse(a.reportedAt),
      );
      const start = (command.page - 1) * PAGE;
      return {
        kind: "person-reports",
        reports: reports.slice(start, start + PAGE),
        nextPage: reports.length > start + PAGE,
        now,
      };
    }
  }
}

export function mergeInbox(
  first: Extract<MemberReply, { kind: "inbox" }>,
  second: Extract<MemberReply, { kind: "inbox" }>,
): MemberReply {
  return {
    ...first,
    requests: [...first.requests, ...second.requests],
    conversations: [...first.conversations, ...second.conversations],
    nextPage: first.nextPage || second.nextPage,
  };
}

export function mergeBlocked(
  first: Extract<MemberReply, { kind: "blocked" }>,
  second: Extract<MemberReply, { kind: "blocked" }>,
): MemberReply {
  return {
    ...first,
    people: [...first.people, ...second.people],
    nextPage: first.nextPage || second.nextPage,
  };
}

import {
  MEMBER_DAY_MS,
  MEMBER_DECLINED_RETRY_MS,
  MEMBER_INTRODUCTION_QUOTA,
  MEMBER_INTRODUCTION_WINDOW_MS,
  MEMBER_REACTION_KINDS,
  SIDEBAR_UNREAD_EXACT_LIMIT,
  memberCommandSchema,
  memberReplySchema,
  appendMemberEvent,
  memberEventsFor,
  latestMemberEvent,
  type MemberCommand,
  type MemberMessage,
  type MemberProfile,
  type MemberReply,
  type StoredMemberConversationEvent,
  type MemberConversationEvent,
} from "../../../shared/memberProtocol.mjs";
import type { Member, ChatMessage } from "./chat/types";
import type { ReportEvidence } from "../../../shared/reportDetails.mjs";
import type { MemberRequest } from "./memberApi";
import {
  messageExpiresAt,
  type MessageRetention,
} from "../../../shared/messageRetention.mjs";

export const MEMBER_SCENARIOS = [
  "receive-introduction",
  "accept",
  "decline",
  "reopen",
  "block",
  "unblock",
  "receive-message",
  "receive-reaction",
  "expire",
] as const;
export type MemberScenario = (typeof MEMBER_SCENARIOS)[number];
export const MEMBER_PRESETS = {
  all: 20,
  incoming: 2,
  outgoing: 2,
  accepted: 3,
  blocked: 8,
  room: 3,
} as const;
export type MemberPreset = keyof typeof MEMBER_PRESETS;
type Contact = {
  state: "pending" | "accepted" | "declined";
  incoming: boolean;
  introduction: MemberMessage | null;
  introductionRead?: boolean;
  introducedAt?: string;
  acceptedAt?: string;
  declinedAt?: string;
  canceledAt?: string;
};
type Peer = {
  person: Member;
  id: string;
  blocked: boolean;
  blockedBy: boolean;
  favorite: boolean;
  contact: Contact | null;
  messages: (MemberMessage & { read: boolean })[];
  hidden?: boolean;
  activityAt?: string;
  events?: StoredMemberConversationEvent[];
  pausedSidebar?: { message: MemberMessage; activityAt: string };
};

const unavailable = () => new Error("member_contact_unavailable");
const live = (message: MemberMessage, now: number) =>
  !message.expiresAt || Date.parse(message.expiresAt) > now;
const paginate = <T>(values: T[], page: number, size = 25) => ({
  values: values.slice((page - 1) * size, page * size),
  nextPage: values.length > page * size,
});

export function createMemberSimulation(self: Member, bio: string) {
  let owner = { ...self };
  const peers = new Map<string, Peer>();
  const reports = new Map<
    string,
    {
      kind: "message" | "person";
      target: string;
      nickname: string;
      reason: Extract<MemberCommand, { action: "report" }>["reason"];
      note: string | null;
      reportedAt: string;
      expiresAt: number;
      message?: MemberMessage;
      messages?: ReportEvidence[];
    }
  >();
  let roomMessages = new Map<string, ChatMessage>();
  let scenarioRooms: {
    id: string;
    unread: number;
    messageCount: number;
    memberCount: number;
    createdAt: string;
  }[] = [];
  const listeners = new Set<() => void>();
  // Who is in the room now: the people kept for their old messages are not.
  let hereIds = new Set<string>();
  let version = 0;
  let resetVersion = 0;
  let gallery: { revision: string | null; images: string[] } = {
    revision: null,
    images: [],
  };
  let introductionTimes: number[] = [];
  let ownFields: Pick<
    MemberProfile,
    | "bio"
    | "interests"
    | "languages"
    | "cityRegion"
    | "country"
    | "openTo"
    | "interestedIn"
    | "sexualInterests"
  > = { bio, interests: [], languages: [], cityRegion: "" };
  const changed = () => {
    version += 1;
    listeners.forEach((listener) => listener());
  };
  const peerFor = (target: string | number): Peer => {
    const peer = [...peers.values()].find((value) => value.id === target);
    if (!peer) throw new Error("member_not_found");
    return peer;
  };
  const reported = (peer: Peer) =>
    [...reports.values()].some(
      (report) =>
        report.target === peer.id &&
        (report.kind === "person" || report.expiresAt > Date.now()),
    );
  const visible = (peer: Peer) =>
    !peer.blocked && !peer.blockedBy && !reported(peer);
  const liveRequest = (peer: Peer, now: number) =>
    Boolean(peer.contact?.introduction && live(peer.contact.introduction, now));
  const canRetry = (peer: Peer, incoming: boolean, now: number) =>
    peer.contact?.state === "declined" &&
    peer.contact.incoming === incoming &&
    (peer.contact.declinedAt ?? peer.contact.canceledAt) !== undefined &&
    Date.parse(peer.contact.declinedAt ?? peer.contact.canceledAt!) +
      MEMBER_DECLINED_RETRY_MS <=
      now;
  const profile = (peer?: Peer): MemberProfile => ({
    id: peer?.id ?? "self",
    nickname: peer?.person.nickname ?? owner.nickname,
    avatar: peer ? (peer.person.avatar ?? null) : (owner.avatar ?? null),
    picture: peer ? (peer.person.picture ?? null) : (owner.picture ?? null),
    age: peer?.person.age ?? (peer ? null : (owner.age ?? null)),
    ...(peer
      ? { bio, interests: [], languages: [], cityRegion: "" }
      : ownFields),
    owner: !peer,
    blocked: peer ? peer.blocked || reported(peer) : false,
    favorite: peer?.favorite ?? false,
    favoritable: Boolean(peer),
    canReopen: Boolean(
      peer &&
      visible(peer) &&
      peer.contact?.state === "declined" &&
      peer.contact.incoming,
    ),
    pendingIntroduction:
      peer &&
      visible(peer) &&
      peer.contact?.state === "pending" &&
      !peer.contact.incoming &&
      liveRequest(peer, Date.now())
        ? (peer.contact.introduction?.text ?? null)
        : null,
    contact:
      peer && !visible(peer)
        ? "unavailable"
        : !peer?.contact || canRetry(peer, false, Date.now())
          ? "none"
          : peer.contact.state === "accepted"
            ? "accepted"
            : peer.contact.state === "pending" &&
                peer.contact.incoming &&
                liveRequest(peer, Date.now())
              ? "incoming"
              : "unavailable",
  });
  const requireAccepted = (peer: Peer) => {
    if (!visible(peer) || peer.contact?.state !== "accepted")
      throw unavailable();
  };
  const respond = (
    peer: Peer,
    incoming: boolean,
    action: "accept" | "decline" | "reopen",
  ) => {
    const contact = peer.contact;
    if (
      !contact ||
      !visible(peer) ||
      contact.incoming !== incoming ||
      (action !== "reopen" && !liveRequest(peer, Date.now())) ||
      contact.state !== (action === "reopen" ? "declined" : "pending")
    )
      throw unavailable();
    contact.introducedAt ??= contact.introduction?.sentAt;
    contact.state = action === "decline" ? "declined" : "accepted";
    const actor = incoming ? "self" : peer.id;
    if (action === "decline") {
      contact.declinedAt = new Date().toISOString();
      peer.events = appendMemberEvent(
        peer.events,
        actor,
        "declined",
        Date.now(),
      );
    } else {
      contact.acceptedAt = new Date().toISOString();
      if (
        action === "reopen" &&
        contact.declinedAt &&
        !memberEventsFor(peer.events, actor, Date.now()).some(
          (event) =>
            event.event === "declined" && event.sentAt === contact.declinedAt,
        )
      )
        peer.events = appendMemberEvent(
          peer.events,
          actor,
          "declined",
          Date.parse(contact.declinedAt),
        );
      delete contact.declinedAt;
    }
  };
  const block = (
    peer: Peer,
    incoming: boolean,
    on: boolean,
    event: MemberConversationEvent["event"] = on ? "blocked" : "unblocked",
    now = Date.now(),
  ) => {
    const actor = incoming ? "self" : peer.id;
    const previous = incoming ? peer.blocked : peer.blockedBy;
    if (
      previous !== on ||
      (event === "reported" &&
        memberEventsFor(peer.events, actor, now)
          .reverse()
          .find((value) => value.own)?.event !== event)
    )
      peer.events = appendMemberEvent(peer.events, actor, event, now);
    if (incoming) peer.blocked = on;
    else peer.blockedBy = on;
    if (incoming && on) peer.favorite = false;
    if (on && peer.contact?.state === "pending") {
      peer.contact.introducedAt ??= peer.contact.introduction?.sentAt;
      peer.contact.state = "declined";
      peer.contact.introduction = null;
      peer.contact.canceledAt = new Date(now).toISOString();
    }
  };
  const message = (
    text: string,
    own: boolean,
    retention: MessageRetention,
    key: string = crypto.randomUUID(),
  ): MemberMessage => {
    const now = Date.now();
    const deadline = messageExpiresAt(retention, now);
    return {
      key,
      text,
      own,
      sentAt: new Date(now).toISOString(),
      expiresAt: deadline === null ? null : new Date(deadline).toISOString(),
      reactions: [],
    };
  };
  const reset = (keepFavorites: boolean) => {
    peers.forEach((peer, key) => {
      if (keepFavorites && !peer.favorite) {
        peers.delete(key);
        return;
      }
      peer.contact = null;
      peer.messages = [];
      peer.events = [];
      peer.hidden = false;
      peer.activityAt = undefined;
      delete peer.pausedSidebar;
      peer.blocked = peer.blockedBy = false;
      if (!keepFavorites) peer.favorite = false;
    });
    ownFields = { bio, interests: [], languages: [], cityRegion: "" };
    gallery = { revision: null, images: [] };
    introductionTimes = [];
    reports.clear();
    scenarioRooms = [];
    resetVersion += 1;
    changed();
  };
  const perform = (command: MemberCommand, now = Date.now()): MemberReply => {
    const ok: MemberReply = { kind: "ok", now };
    const all = [...peers.values()];
    const ownMessageReports = (target: string) =>
      [...reports.entries()].flatMap(([key, report]) =>
        report.target === target && report.expiresAt > now && report.message
          ? [
              {
                key,
                text: report.message.text,
                sentAt: report.message.sentAt,
                reason: report.reason,
                note: report.note,
                reportedAt: report.reportedAt,
              },
            ]
          : report.target === target && report.expiresAt > now
            ? (report.messages ?? []).flatMap((message) =>
                message.kind === "private"
                  ? [
                      {
                        key: message.key,
                        text: message.text,
                        sentAt: message.sentAt,
                        reason: report.reason,
                        note: report.note,
                        reportedAt: report.reportedAt,
                      },
                    ]
                  : [],
              )
            : [],
      );
    switch (command.action) {
      case "message-reports":
        return {
          kind: "message-reports",
          reports: ownMessageReports(peerFor(command.target).id).filter(
            (report) => command.keys.includes(report.key),
          ),
          now,
        };
      case "profile":
        return {
          kind: "profile",
          profile: profile(
            command.target === "self" ? undefined : peerFor(command.target),
          ),
          reports: ownMessageReports(
            command.target === "self" ? "self" : peerFor(command.target).id,
          ),
          now,
        };
      case "gallery":
        if (command.target !== "self") {
          peerFor(command.target);
          return { kind: "gallery", revision: null, images: [], now };
        }
        return { kind: "gallery", ...gallery, now };
      case "save-gallery":
        if (gallery.revision !== command.revision)
          throw new Error("gallery_changed");
        gallery = { revision: crypto.randomUUID(), images: command.images };
        changed();
        return { kind: "gallery", ...gallery, now };
      case "unread":
        return {
          kind: "unread",
          count: all
            .filter(visible)
            .reduce(
              (count, peer) =>
                count +
                Number(
                  peer.contact?.state === "pending" &&
                    peer.contact.incoming &&
                    liveRequest(peer, now) &&
                    !peer.contact.introductionRead,
                ) +
                peer.messages.filter(
                  (value) => !value.own && !value.read && live(value, now),
                ).length,
              0,
            ),
          now,
        };
      case "save-profile":
        ownFields = {
          bio: command.bio,
          interests: command.interests,
          languages: command.languages,
          cityRegion: command.cityRegion,
          country: command.country ?? ownFields.country,
          openTo: command.openTo ?? ownFields.openTo,
          interestedIn: command.interestedIn ?? ownFields.interestedIn,
          sexualInterests: command.sexualInterests ?? ownFields.sexualInterests,
        };
        changed();
        return { kind: "profile", profile: profile(), now };
      case "inbox": {
        const page = paginate(
          all.filter(
            (peer) =>
              visible(peer) &&
              (peer.contact?.state === "accepted" ||
                (peer.contact?.state === "pending" &&
                  peer.contact.incoming &&
                  liveRequest(peer, now))),
          ),
          command.page,
        );
        return {
          kind: "inbox",
          requests: page.values.flatMap((peer) =>
            peer.contact?.state === "pending" && peer.contact.introduction
              ? [{ profile: profile(peer), message: peer.contact.introduction }]
              : [],
          ),
          conversations: page.values
            .filter((peer) => peer.contact?.state === "accepted")
            .map((peer) => ({
              ...profile(peer),
              unread: peer.messages.filter(
                (value) => !value.own && !value.read && live(value, now),
              ).length,
            })),
          nextPage: page.nextPage,
          now,
        };
      }
      case "private-chats": {
        const page = paginate(
          all
            .filter(
              (peer) =>
                visible(peer) &&
                !peer.hidden &&
                peer.contact &&
                peer.contact.state !== "declined" &&
                (peer.contact.state !== "pending" || liveRequest(peer, now)),
            )
            .sort((a, b) =>
              (b.activityAt ?? "").localeCompare(a.activityAt ?? ""),
            ),
          command.page,
        );
        return {
          kind: "private-chats",
          chats: page.values.map((peer) => {
            const pause =
              command.cappedUnread &&
              command.pauseSaturatedPreviews &&
              peer.contact?.state === "accepted";
            const unreadMessages: Peer["messages"] = [];
            if (!pause || !peer.pausedSidebar) {
              for (const value of peer.messages) {
                if (!value.own && !value.read && live(value, now)) {
                  unreadMessages.push(value);
                  if (
                    command.cappedUnread &&
                    unreadMessages.length > SIDEBAR_UNREAD_EXACT_LIMIT
                  )
                    break;
                }
              }
            }
            const unread =
              peer.contact?.state === "pending"
                ? Number(
                    peer.contact.incoming && !peer.contact.introductionRead,
                  )
                : pause && peer.pausedSidebar
                  ? SIDEBAR_UNREAD_EXACT_LIMIT + 1
                  : unreadMessages.length;
            if (pause && !peer.pausedSidebar) {
              const message = unreadMessages[SIDEBAR_UNREAD_EXACT_LIMIT];
              if (message)
                peer.pausedSidebar = { message, activityAt: message.sentAt };
            }
            const paused = pause ? peer.pausedSidebar : undefined;
            const lastMessage = paused
              ? live(paused.message, now)
                ? paused.message
                : undefined
              : [
                  ...(peer.contact?.introduction
                    ? [peer.contact.introduction]
                    : []),
                  ...peer.messages,
                ]
                  .filter((value) => live(value, now))
                  .reverse()
                  .sort((a, b) => b.sentAt.localeCompare(a.sentAt))[0];
            const lastEvent = latestMemberEvent(
              peer.events,
              "self",
              now,
              peer.contact?.state === "accepted" && peer.contact.acceptedAt
                ? {
                    own: peer.contact.incoming,
                    sentAt: peer.contact.acceptedAt,
                  }
                : undefined,
            );
            return {
              profile: profile(peer),
              activityAt:
                paused?.activityAt ??
                peer.activityAt ??
                peer.contact!.introduction!.sentAt,
              unread: command.cappedUnread
                ? Math.min(SIDEBAR_UNREAD_EXACT_LIMIT + 1, unread)
                : unread,
              ...(lastMessage
                ? {
                    lastMessage: {
                      ...lastMessage,
                      introduction:
                        lastMessage.key === peer.contact?.introduction?.key,
                    },
                  }
                : {}),
              ...(lastEvent ? { lastEvent } : {}),
            };
          }),
          nextPage: page.nextPage,
          now,
        };
      }
      case "hide-chat": {
        const peer = peerFor(command.target);
        if (!peer.contact) throw unavailable();
        peer.hidden = true;
        delete peer.pausedSidebar;
        break;
      }
      case "blocked": {
        const page = paginate(
          all.filter((peer) => peer.blocked || reported(peer)),
          command.page,
        );
        return {
          kind: "blocked",
          people: page.values.map((peer) => {
            const report = [...reports.values()]
              .reverse()
              .find(
                (value) => value.target === peer.id && value.expiresAt > now,
              );
            const lastMessage = peer.hidden
              ? undefined
              : peer.pausedSidebar
                ? live(peer.pausedSidebar.message, now)
                  ? peer.pausedSidebar.message
                  : undefined
                : [
                    ...(peer.contact?.introduction
                      ? [peer.contact.introduction]
                      : []),
                    ...(peer.contact?.state === "accepted"
                      ? peer.messages
                      : []),
                  ]
                    .filter((value) => live(value, now))
                    .reduce<MemberMessage | undefined>(
                      (latest, value) =>
                        !latest || value.sentAt >= latest.sentAt
                          ? value
                          : latest,
                      undefined,
                    );
            const lastEvent = latestMemberEvent(
              peer.events,
              "self",
              now,
              peer.contact?.state === "accepted" && peer.contact.acceptedAt
                ? {
                    own: peer.contact.incoming,
                    sentAt: peer.contact.acceptedAt,
                  }
                : undefined,
            );
            return {
              profile: profile(peer),
              ...(lastMessage ? { lastMessage } : {}),
              ...(lastEvent ? { lastEvent } : {}),
              report: report
                ? {
                    reason: report.reason,
                    note: report.note,
                    reportedAt: report.reportedAt,
                  }
                : null,
            };
          }),
          nextPage: page.nextPage,
          now,
        };
      }
      case "person-reports": {
        const page = paginate(
          [...reports.values()]
            .filter(
              (report) => report.kind === "person" || report.expiresAt > now,
            )
            .reverse(),
          command.page,
        );
        return {
          kind: "person-reports",
          reports: page.values.map((report) => ({
            target: report.target,
            nickname: report.nickname,
            reason: report.reason,
            note: report.note,
            reportedAt: report.reportedAt,
            ...(report.kind === "message" && report.message
              ? {
                  legacy: true,
                  messages: [
                    {
                      kind: "private" as const,
                      key: report.message.key,
                      text: report.message.text,
                      sentAt: report.message.sentAt,
                    },
                  ],
                }
              : report.messages
                ? {
                    messages: report.messages.map((message) =>
                      report.expiresAt > now
                        ? message
                        : { ...message, text: null, sentAt: null },
                    ),
                  }
                : {}),
          })),
          nextPage: page.nextPage,
          now,
        };
      }
      case "favorites": {
        const page = paginate(
          all.filter((peer) => peer.favorite),
          command.page,
        );
        return {
          kind: "favorites",
          people: page.values.map((peer) => profile(peer)),
          nextPage: page.nextPage,
          now,
        };
      }
      case "conversation": {
        const peer = peerFor(command.target);
        if (peer.pausedSidebar) {
          delete peer.pausedSidebar;
          changed();
        }
        const contact = peer.contact;
        const intro = contact?.introduction;
        const introducedAt = contact?.introducedAt ?? intro?.sentAt;
        const status = {
          events: memberEventsFor(peer.events, "self", now),
          blockedBy: peer.blockedBy,
          reports: ownMessageReports(peer.id),
          ...(command.page === 1 &&
          contact &&
          introducedAt &&
          (contact.state === "pending" ||
            contact.state === "accepted" ||
            contact.state === "declined")
            ? {
                request: {
                  own: !contact.incoming,
                  sentAt: introducedAt,
                  messageKey: intro && live(intro, now) ? intro.key : null,
                  acceptedAt: contact.acceptedAt ?? null,
                  ...(contact.state === "declined" &&
                  contact.incoming &&
                  contact.declinedAt
                    ? { declinedAt: contact.declinedAt }
                    : {}),
                  ...(contact.state === "declined" &&
                  !contact.incoming &&
                  (contact.declinedAt ?? contact.canceledAt)
                    ? {
                        retryAt: new Date(
                          Date.parse(
                            contact.declinedAt ?? contact.canceledAt!,
                          ) + MEMBER_DECLINED_RETRY_MS,
                        ).toISOString(),
                      }
                    : {}),
                },
              }
            : {}),
        };
        const page = paginate(
          peer.messages
            .filter((value) => live(value, now))
            .sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt)),
          command.page,
          50,
        );
        return {
          kind: "conversation",
          ...status,
          profile: profile(peer),
          messages: [
            ...(command.page === 1 && intro && live(intro, now) ? [intro] : []),
            ...page.values,
          ].sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt)),
          nextPage: page.nextPage,
          now,
        };
      }
      case "introduction": {
        const peer = peerFor(command.target);
        if (!visible(peer) || (peer.contact && !canRetry(peer, false, now)))
          throw unavailable();
        introductionTimes = introductionTimes.filter(
          (time) => time > now - MEMBER_INTRODUCTION_WINDOW_MS,
        );
        if (introductionTimes.length >= MEMBER_INTRODUCTION_QUOTA)
          throw new Error("member_introduction_limit");
        peer.contact = {
          state: "pending",
          incoming: false,
          introduction: message(
            command.text,
            true,
            command.retention ?? "never",
            `intro-${crypto.randomUUID()}`,
          ),
        };
        delete peer.pausedSidebar;
        peer.hidden = false;
        peer.activityAt = new Date(now).toISOString();
        introductionTimes.push(now);
        break;
      }
      case "accept":
      case "decline":
      case "reopen":
        respond(peerFor(command.target), true, command.action);
        break;
      case "block":
      case "unblock": {
        const peer = peerFor(command.target);
        if (command.action === "unblock" && reported(peer))
          throw new Error("person_report_active");
        block(peer, true, command.action === "block");
        break;
      }
      case "withdraw-person-report": {
        const peer = peerFor(command.target);
        for (const [key, report] of reports) {
          if (report.target === peer.id) reports.delete(key);
        }
        block(peer, true, false, "report-withdrawn", now);
        break;
      }
      case "favorite":
      case "unfavorite": {
        const peer = peerFor(command.target);
        if (command.action === "favorite" && !visible(peer))
          throw unavailable();
        peer.favorite = command.action === "favorite";
        break;
      }
      case "send": {
        const peer = peerFor(command.target);
        requireAccepted(peer);
        const previous = all
          .flatMap((value) => value.messages)
          .find((value) => value.key === command.key);
        if (previous) {
          if (
            !peer.messages.includes(previous) ||
            !previous.own ||
            previous.text !== command.text
          )
            throw unavailable();
          return ok;
        }
        if (
          all
            .flatMap((value) => value.messages)
            .filter(
              (value) => value.own && Date.parse(value.sentAt) > now - 5000,
            ).length >= 5
        )
          throw new Error("member_message_limit");
        peer.messages.push({
          ...message(
            command.text,
            true,
            command.retention ?? "never",
            command.key,
          ),
          read: true,
        });
        peer.hidden = false;
        peer.activityAt = new Date(now).toISOString();
        break;
      }
      case "react": {
        const peer = peerFor(command.target);
        requireAccepted(peer);
        const received = [
          ...(peer.contact?.introduction ? [peer.contact.introduction] : []),
          ...peer.messages,
        ].find(
          (value) =>
            value.key === command.key && !value.own && live(value, now),
        );
        if (!received) throw unavailable();
        if (received.reactions.includes(command.emoji))
          received.reactions = received.reactions.filter(
            (emoji) => emoji !== command.emoji,
          );
        else if (received.reactions.length >= MEMBER_REACTION_KINDS)
          throw new Error("invalid_member_request");
        else received.reactions = [...received.reactions, command.emoji];
        break;
      }
      case "read": {
        const peer = peerFor(command.target);
        if (
          visible(peer) &&
          peer.contact?.state === "pending" &&
          peer.contact.incoming
        ) {
          if (!liveRequest(peer, now)) throw unavailable();
          if (
            !peer.contact.introductionRead &&
            peer.contact.introduction &&
            command.keys.includes(peer.contact.introduction.key)
          ) {
            peer.contact.introductionRead = true;
            changed();
          }
          return ok;
        }
        requireAccepted(peer);
        const wasPaused = !!peer.pausedSidebar;
        delete peer.pausedSidebar;
        let updated = false;
        peer.messages.forEach((value) => {
          if (
            !value.own &&
            !value.read &&
            live(value, now) &&
            command.keys.includes(value.key)
          ) {
            value.read = true;
            updated = true;
          }
        });
        if (updated || wasPaused) changed();
        return ok;
      }
      case "report": {
        const peer = peerFor(command.target);
        if (reports.has(command.key)) {
          if (reports.get(command.key)?.target !== peer.id) throw unavailable();
          block(peer, true, true, "reported", now);
          break;
        }
        if (!visible(peer)) throw unavailable();
        const selected = [peer.contact?.introduction, ...peer.messages].find(
          (value) =>
            value?.key === command.key && !value.own && live(value, now),
        );
        if (!selected) throw unavailable();
        reports.set(command.key, {
          kind: "message",
          target: peer.id,
          nickname: peer.person.nickname,
          reason: command.reason,
          note: command.note || null,
          reportedAt: new Date(now).toISOString(),
          expiresAt: now + 30 * MEMBER_DAY_MS,
          message: { ...selected },
        });
        block(peer, true, true, "reported", now);
        break;
      }
      case "report-person": {
        const peer = peerFor(command.target);
        if (peer.person.role === "moderator") throw unavailable();
        const existing = reports.get(command.key);
        if (
          existing &&
          (existing.target !== peer.id ||
            existing.reason !== command.reason ||
            existing.note !== (command.note || null) ||
            JSON.stringify(
              (existing.messages ?? []).map(
                ({ text: _text, sentAt: _sentAt, ...reference }) => reference,
              ),
            ) !== JSON.stringify(command.messages ?? []))
        )
          throw unavailable();
        const selected: ReportEvidence[] = (command.messages ?? []).map(
          (reference) => {
            if (reference.kind === "room") {
              const message = roomMessages.get(reference.key);
              if (
                !message ||
                message.guestId !== peer.person.guestId ||
                message.roomSlug !== reference.roomSlug
              )
                throw unavailable();
              return {
                ...reference,
                text: message.text,
                sentAt: message.sentAt,
              };
            }
            const message = [peer.contact?.introduction, ...peer.messages].find(
              (value) =>
                value?.key === reference.key && !value.own && live(value, now),
            );
            if (!message) throw unavailable();
            return { ...reference, text: message.text, sentAt: message.sentAt };
          },
        );
        if (!existing)
          reports.set(command.key, {
            kind: "person",
            target: peer.id,
            nickname: peer.person.nickname,
            reason: command.reason,
            note: command.note || null,
            reportedAt: new Date(now).toISOString(),
            expiresAt: now + 30 * MEMBER_DAY_MS,
            ...(selected.length ? { messages: selected } : {}),
          });
        block(peer, true, true, "reported", now);
        break;
      }
      case "prune":
        throw new Error("invalid_request");
    }
    changed();
    return ok;
  };
  const request: MemberRequest = async (command, signal) => {
    signal?.throwIfAborted();
    const parsed = memberCommandSchema.safeParse(command);
    if (!parsed.success) throw new Error("invalid_request");
    return memberReplySchema.parse(perform(parsed.data));
  };
  return {
    request,
    setRoomMessages: (messages: ChatMessage[]) => {
      roomMessages = new Map(
        messages.flatMap((message) => {
          const previous = roomMessages.get(message.id);
          return !message.banned
            ? [[message.id, { ...message }] as const]
            : previous
              ? [[message.id, previous] as const]
              : [];
        }),
      );
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    snapshot: () => version,
    get resetVersion() {
      return resetVersion;
    },
    get scenarioRooms() {
      return scenarioRooms;
    },
    readScenarioRoom: (id: string) => {
      scenarioRooms = scenarioRooms.map((room) =>
        room.id === id ? { ...room, unread: 0 } : room,
      );
      changed();
    },
    removeScenarioRoom: (id: string) => {
      scenarioRooms = scenarioRooms.filter((room) => room.id !== id);
      changed();
    },
    get people() {
      return [...peers.values()].map((peer) => profile(peer));
    },
    // The people in the room now, as the room lists them.
    get here() {
      return [...peers.values()]
        .filter((peer) => hereIds.has(peer.person.guestId))
        .map((peer) => profile(peer));
    },
    targetFor: (target: string) =>
      target === "self"
        ? "self"
        : (peers.get(target)?.id ??
          [...peers.values()].find((peer) => peer.id === target)?.id ??
          null),
    // Who a person in the list is, as the room knows them.
    personFor: (target: string): Member | undefined =>
      [...peers.values()].find((peer) => peer.id === target)?.person,
    isMember: (target: string) =>
      [...peers.values()].some(
        (peer) => peer.person.guestId === target || peer.id === target,
      ),
    setPeople: (people: Member[], remembered: Member[] = []) => {
      let updated = false;
      const here = new Set(people.map((person) => person.guestId));
      if (
        here.size !== hereIds.size ||
        [...here].some((guestId) => !hereIds.has(guestId))
      ) {
        hereIds = here;
        updated = true;
      }
      const currentOwner = people.find(
        (person) => person.guestId === self.guestId,
      );
      if (
        currentOwner &&
        JSON.stringify(currentOwner) !== JSON.stringify(owner)
      ) {
        owner = { ...currentOwner };
        updated = true;
      }
      [...remembered, ...people]
        .filter((person) => person.guestId.startsWith("fake-"))
        .forEach((person) => {
          const previous = peers.get(person.guestId);
          if (previous) {
            if (JSON.stringify(previous.person) !== JSON.stringify(person)) {
              previous.person = { ...person };
              updated = true;
            }
          } else {
            peers.set(person.guestId, {
              person: { ...person },
              id: `m-${crypto.randomUUID().replaceAll("-", "")}`,
              blocked: false,
              blockedBy: false,
              favorite: false,
              contact: null,
              messages: [],
            });
            updated = true;
          }
        });
      if (updated) changed();
    },
    applyPreset: (
      preset: MemberPreset,
      guestIds: string[],
      introductionText: string,
      replyText: string,
    ) => {
      if (
        guestIds.length !== MEMBER_PRESETS[preset] ||
        new Set(guestIds).size !== guestIds.length
      )
        throw new Error("invalid_request");
      const selected = guestIds.map((id) => peers.get(id));
      if (
        selected.some(
          (peer) =>
            !peer ||
            !hereIds.has(peer.person.guestId) ||
            peer.contact ||
            peer.messages.length ||
            peer.blocked ||
            peer.blockedBy ||
            peer.favorite ||
            reported(peer),
        )
      )
        throw new Error("member_contact_unavailable");
      const people = selected.filter(
        (peer): peer is Peer => peer !== undefined,
      );
      const incoming = preset === "all" || preset === "incoming" ? 2 : 0;
      const outgoing = preset === "all" || preset === "outgoing" ? 2 : 0;
      const accepted = preset === "all" || preset === "accepted" ? 3 : 0;
      const blocked = preset === "all" || preset === "blocked";
      const now = Date.now();
      const minute = 60_000;
      const hour = 60 * minute;
      const ages = [
        5 * minute,
        3 * hour,
        2 * MEMBER_DAY_MS,
        7 * MEMBER_DAY_MS,
        2 * minute,
        6 * hour,
        14 * MEMBER_DAY_MS,
        6 * hour,
        7 * hour,
        45 * MEMBER_DAY_MS,
        90 * MEMBER_DAY_MS,
      ];
      const activityTime = (index: number) => now - (ages[index] ?? 12 * hour);
      const historyTime = (step: number) => now - 12 * hour + step * hour;
      const seedPending = (peer: Peer, incoming: boolean, index: number) => {
        const sentAt = new Date(activityTime(index)).toISOString();
        peer.contact = {
          state: "pending",
          incoming,
          introduction: {
            ...message(
              introductionText,
              !incoming,
              "never",
              `intro-${crypto.randomUUID()}`,
            ),
            sentAt,
          },
        };
        peer.activityAt = sentAt;
      };
      const seedAccepted = (
        peer: Peer,
        index: number,
        unread = 0,
        replies = true,
      ) => {
        const latest = activityTime(index);
        const acceptedAt = new Date(latest - MEMBER_DAY_MS).toISOString();
        peer.contact = {
          state: "accepted",
          incoming: false,
          acceptedAt,
          introduction: {
            ...message(
              introductionText,
              true,
              "never",
              `intro-${crypto.randomUUID()}`,
            ),
            sentAt: new Date(latest - 2 * MEMBER_DAY_MS).toISOString(),
          },
        };
        peer.messages = replies
          ? [
              { ...message(replyText, true, "never"), read: true },
              ...Array.from({ length: Math.max(1, unread) }, () => ({
                ...message(replyText, false, "never"),
                read: unread === 0,
              })),
            ]
          : [];
        peer.messages.forEach((value, index) => {
          value.sentAt = new Date(
            latest - hour + (index * hour) / (peer.messages.length - 1),
          ).toISOString();
        });
        peer.activityAt = peer.messages.at(-1)?.sentAt ?? acceptedAt;
      };
      // The final five people cover unblocking and partially unlocked mutual blocks.
      const blockHistories: ["self" | "other", boolean][][] = [
        [
          ["self", true],
          ["self", false],
        ],
        [
          ["other", true],
          ["other", false],
        ],
        [
          ["self", true],
          ["other", true],
          ["self", false],
          ["other", false],
        ],
        [
          ["self", true],
          ["other", true],
          ["other", false],
        ],
        [
          ["self", true],
          ["other", true],
          ["self", false],
        ],
      ];
      people.forEach((peer, index) => {
        if (preset === "blocked") {
          if (index === 0 || index >= 6) seedAccepted(peer, index);
          if (index === 2 || index === 5) seedPending(peer, true, index);
          if (index === 3) seedPending(peer, false, index);
          const introduction = peer.contact?.introduction;
          [introduction, ...peer.messages].forEach((value, step) => {
            if (value) value.sentAt = new Date(historyTime(step)).toISOString();
          });
          if (peer.contact?.state === "accepted")
            peer.contact.acceptedAt = new Date(
              historyTime(0) + 1,
            ).toISOString();
          const continueChat = () => {
            peer.messages.push(
              {
                ...message(replyText, true, "never"),
                sentAt: new Date(historyTime(5)).toISOString(),
                read: true,
              },
              {
                ...message(replyText, false, "never"),
                sentAt: new Date(historyTime(6)).toISOString(),
                read: true,
              },
            );
            peer.activityAt = new Date(historyTime(6)).toISOString();
          };
          if (index < 4) {
            block(
              peer,
              index === 1 || index === 2,
              true,
              "blocked",
              historyTime(3),
            );
            if (index === 0) {
              block(peer, false, false, "unblocked", historyTime(4));
              continueChat();
            }
          } else {
            if (index === 7) {
              block(peer, true, true, "blocked", historyTime(3));
              block(peer, true, false, "unblocked", historyTime(4));
              continueChat();
            }
            const evidence =
              index === 5
                ? [peer.contact!.introduction!]
                : index >= 6
                  ? peer.messages.filter((value) => !value.own)
                  : [];
            perform(
              {
                action: "report-person",
                target: peer.id,
                key: crypto.randomUUID(),
                reason: index === 4 || index === 5 ? "spam" : "harassment",
                messages: evidence.map((value) => ({
                  kind: "private",
                  key: value.key,
                  page: 1,
                })),
              },
              historyTime(index === 7 ? 7 : 3),
            );
            if (index === 6) {
              perform(
                { action: "withdraw-person-report", target: peer.id },
                historyTime(4),
              );
              continueChat();
            }
          }
          return;
        }
        if (index < incoming + outgoing) {
          seedPending(peer, index < incoming, index);
        } else if (index < incoming + outgoing + accepted) {
          seedAccepted(
            peer,
            index,
            index === incoming + outgoing
              ? preset === "all"
                ? SIDEBAR_UNREAD_EXACT_LIMIT + 1
                : 2
              : preset === "all" && index === incoming + outgoing + 1
                ? 1
                : 0,
          );
        } else if (blocked && index === incoming + outgoing + accepted) {
          seedAccepted(peer, index);
          block(peer, false, true);
        } else if (blocked && index === incoming + outgoing + accepted + 1) {
          seedAccepted(peer, index);
          block(peer, true, true);
        }
        if (preset === "all") {
          if (index === 9 || index === 10) {
            seedAccepted(peer, index, 0, index === 9);
            peer.favorite = true;
          }
          if (index === 11 || index === 12) peer.favorite = true;
          if (index >= 11 && index <= 14) {
            if (index === 11) {
              seedPending(peer, true, index);
              const introduction = peer.contact!.introduction!;
              perform(
                {
                  action: "report-person",
                  target: peer.id,
                  key: crypto.randomUUID(),
                  reason: "spam",
                  messages: [
                    { kind: "private", key: introduction.key, page: 1 },
                  ],
                },
                now - 2 * hour,
              );
            } else if (index === 13) {
              perform(
                {
                  action: "report-person",
                  target: peer.id,
                  key: crypto.randomUUID(),
                  reason: "spam",
                  messages: [],
                },
                now - 2 * hour,
              );
            } else {
              seedAccepted(peer, index);
              if (index === 12) {
                const received = peer.messages.find((value) => !value.own);
                if (!received) throw new Error("Missing scenario message");
                perform(
                  {
                    action: "report",
                    target: peer.id,
                    key: received.key,
                    reason: "harassment",
                  },
                  now - 2 * hour,
                );
              }
            }
            if (index === 14) {
              block(peer, false, true, "blocked", now - 3 * hour);
              block(peer, true, true, "blocked", now - 2 * hour);
            }
          }
          const history = blockHistories[index - 15];
          if (history) {
            seedAccepted(peer, index);
            history.forEach(([actor, on], step) =>
              block(
                peer,
                actor === "self",
                on,
                on ? "blocked" : "unblocked",
                now - 3 * hour + step * 20 * minute,
              ),
            );
          }
        }
      });
      if (preset === "all") {
        scenarioRooms = [
          ...scenarioRooms,
          ...[SIDEBAR_UNREAD_EXACT_LIMIT + 1, 1].map((messageCount, index) => ({
            id: `scenario-room-${crypto.randomUUID()}`,
            unread: messageCount,
            messageCount,
            memberCount: messageCount,
            createdAt: new Date(
              now - (index ? 2 * MEMBER_DAY_MS : hour),
            ).toISOString(),
          })),
        ];
      }
      changed();
    },
    trigger: (scenario: MemberScenario, target: string, text: string) => {
      const peer = peerFor(target);
      switch (scenario) {
        case "receive-introduction":
        case "receive-message": {
          const parsed = memberCommandSchema.safeParse({
            action:
              scenario === "receive-introduction" ? "introduction" : "send",
            target,
            text,
            key: crypto.randomUUID(),
          });
          if (!parsed.success || !("text" in parsed.data))
            throw new Error("invalid_request");
          if (scenario === "receive-introduction") {
            if (!visible(peer)) throw unavailable();
            if (peer.contact && !canRetry(peer, true, Date.now()))
              throw unavailable();
            peer.messages = [];
            delete peer.pausedSidebar;
            peer.contact = {
              state: "pending",
              incoming: true,
              introduction: message(
                parsed.data.text,
                false,
                "never",
                `intro-${crypto.randomUUID()}`,
              ),
            };
          } else {
            requireAccepted(peer);
            peer.messages.push({
              ...message(parsed.data.text, false, "never"),
              read: false,
            });
          }
          peer.hidden = false;
          peer.activityAt = new Date().toISOString();
          break;
        }
        case "receive-reaction": {
          requireAccepted(peer);
          const sent = [...peer.messages]
            .reverse()
            .find((value) => value.own && live(value, Date.now()));
          if (!sent) throw unavailable();
          if (!sent.reactions.includes("👍"))
            sent.reactions = [...sent.reactions, "👍"];
          break;
        }
        case "accept":
        case "decline":
        case "reopen":
          respond(peer, false, scenario);
          break;
        case "block":
        case "unblock":
          block(peer, false, scenario === "block");
          break;
        case "expire": {
          const expired = new Date(Date.now() - 1).toISOString();
          peer.messages.forEach((value) => {
            value.expiresAt = expired;
          });
          if (peer.contact?.state === "accepted" && peer.contact.introduction)
            peer.contact.introduction.expiresAt = expired;
          break;
        }
        default:
          throw new Error("invalid_request");
      }
      changed();
    },
    reset: () => reset(false),
    leaveTestLab: () => reset(true),
  };
}

export type MemberSimulation = ReturnType<typeof createMemberSimulation>;

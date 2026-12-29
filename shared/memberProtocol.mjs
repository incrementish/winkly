import { z } from "zod";
import { messageRetentionSchema } from "./messageRetention.mjs";
import {
  reportNoteSchema,
  reportReasonSchema,
  reportMessageReferenceSchema,
  reportEvidenceSchema,
  REPORT_MESSAGE_LIMIT,
} from "./reportDetails.mjs";

export const MEMBER_INTRODUCTION_LIMIT = 500;
export const MEMBER_MESSAGE_LIMIT = 2000;
// Sidebar counts use one extra value to mean "more than five".
export const SIDEBAR_UNREAD_EXACT_LIMIT = 5;
export const MEMBER_DAY_MS = 24 * 60 * 60 * 1000;
export const MEMBER_DECLINED_RETRY_MS = 7 * MEMBER_DAY_MS;
export const MEMBER_INTRODUCTION_QUOTA = 20;
export const MEMBER_INTRODUCTION_WINDOW_MS = 60 * 60 * 1000;
// As many different emoji as one message can carry, as in the rooms.
export const MEMBER_REACTION_KINDS = 20;

const target = z.union([
  z.number().int().positive(),
  // A guest's id is a UUID; guests have private conversations like members, but only for the length of their session.
  z
    .string()
    .regex(
      /^(self|m-[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/,
    ),
]);
const text = (maximum) => z.string().trim().min(1).max(maximum);
const page = z.number().int().min(1).max(10000).default(1);
export const memberCommandSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.enum([
      "profile",
      "accept",
      "decline",
      "reopen",
      "block",
      "unblock",
      "favorite",
      "unfavorite",
      "hide-chat",
    ]),
    target,
  }),
  z.object({
    action: z.literal("read"),
    target,
    keys: z.array(z.string().min(1).max(100)).max(51),
  }),
  z.object({ action: z.literal("conversation"), target, page }),
  z.object({
    action: z.literal("message-reports"),
    target,
    keys: z.array(z.string().min(1).max(100)).max(REPORT_MESSAGE_LIMIT),
  }),
  z.object({
    action: z.literal("react"),
    target,
    key: z.string().min(1).max(100),
    emoji: z.string().min(1).max(64),
  }),
  z.object({
    action: z.literal("introduction"),
    target,
    text: text(MEMBER_INTRODUCTION_LIMIT),
    retention: messageRetentionSchema.optional(),
  }),
  z.object({
    action: z.literal("send"),
    target,
    text: text(MEMBER_MESSAGE_LIMIT),
    key: z.string().uuid(),
    retention: messageRetentionSchema.optional(),
  }),
  z.object({
    action: z.literal("report"),
    target,
    key: z.string().min(1).max(100),
    reason: reportReasonSchema,
    note: reportNoteSchema.optional(),
  }),
  z.object({
    action: z.literal("report-person"),
    target,
    key: z.string().uuid(),
    reason: reportReasonSchema,
    note: reportNoteSchema.optional(),
    messages: z
      .array(reportMessageReferenceSchema)
      .max(REPORT_MESSAGE_LIMIT)
      .optional(),
  }),
  z.object({
    action: z.literal("withdraw-person-report"),
    target,
    roomSlugs: z
      .array(z.string().min(1).max(100))
      .max(REPORT_MESSAGE_LIMIT)
      .optional(),
  }),
  z.object({ action: z.literal("inbox"), page }),
  z.object({
    action: z.literal("private-chats"),
    page,
    cappedUnread: z.boolean().optional(),
    // At saturation, use the sixth live unread message as the preview.
    pauseSaturatedPreviews: z.boolean().optional(),
  }),
  z.object({ action: z.literal("blocked"), page }),
  z.object({ action: z.literal("person-reports"), page }),
  z.object({ action: z.literal("favorites"), page }),
  z.object({ action: z.literal("unread") }),
  z.object({ action: z.literal("prune") }),
  z.object({ action: z.literal("gallery"), target }),
  z.object({
    action: z.literal("save-gallery"),
    revision: z.string().uuid().nullable(),
    images: z
      .array(
        z
          .string()
          .max(700000)
          // A new image, or one already saved: its stored id, or the link the server gave out for it.
          .regex(
            /^(data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}|r2:[a-f0-9]{32}|https?:\/\/[^\s?#]+\/gallery-images\/[a-f0-9]{32}\.webp(\?[^\s#]*)?)$/,
          ),
      )
      .max(5),
  }),
  z.object({
    action: z.literal("save-profile"),
    bio: z.string().trim().max(1000),
    interests: z.array(text(40)).max(100),
    languages: z.array(text(40)).max(100),
    cityRegion: z.string().trim().max(80),
    country: z.string().trim().max(100).optional(),
    openTo: z.array(text(40)).max(100).optional(),
    interestedIn: z.array(text(40)).max(100).optional(),
    sexualInterests: z.array(text(40)).max(100).optional(),
  }),
]);
export const memberProfileSchema = z.object({
  id: z.string().min(1),
  nickname: z.string().min(1),
  avatar: z.string().nullable(),
  picture: z.string().nullable(),
  age: z.number().nullable(),
  bio: z.string(),
  interests: z.array(z.string()),
  languages: z.array(z.string()),
  cityRegion: z.string(),
  country: z.string().default(""),
  openTo: z.array(z.string()).default([]),
  interestedIn: z.array(z.string()).default([]),
  sexualInterests: z.array(z.string()).default([]),
  owner: z.boolean(),
  blocked: z.boolean(),
  favorite: z.boolean(),
  favoritable: z.boolean(),
  canReopen: z.boolean(),
  pendingIntroduction: z.string().nullable(),
  contact: z.enum(["none", "incoming", "accepted", "unavailable"]),
});
const message = z.object({
  key: z.string(),
  text: z.string(),
  own: z.boolean(),
  sentAt: z.string().datetime(),
  expiresAt: z.string().datetime().nullable(),
  // The emoji the recipient has given it; only the recipient can react.
  reactions: z
    .array(z.string().min(1).max(64))
    .max(MEMBER_REACTION_KINDS)
    .default([]),
});
const conversationEvent = z.object({
  key: z.string().uuid(),
  event: z.enum([
    "blocked",
    "unblocked",
    "reported",
    "report-withdrawn",
    "declined",
  ]),
  own: z.boolean(),
  sentAt: z.string().datetime(),
});
const storedConversationEvents = z.array(
  conversationEvent.omit({ own: true }).extend({ actor: z.string().min(1) }),
);
export function appendMemberEvent(events, actor, event, now) {
  return [
    ...storedConversationEvents
      .parse(events ?? [])
      .filter(
        (value) =>
          value.event === "declined" ||
          Date.parse(value.sentAt) > now - MEMBER_DAY_MS,
      ),
    {
      key: crypto.randomUUID(),
      actor,
      event,
      sentAt: new Date(now).toISOString(),
    },
  ];
}
export function memberEventsFor(events, actor, now) {
  const retained = storedConversationEvents
    .parse(events ?? [])
    .filter(
      (value) =>
        value.event === "declined" ||
        Date.parse(value.sentAt) > now - MEMBER_DAY_MS,
    );
  const nextByActor = new Map();
  const superseded = new Set();
  // A report upgrades the preceding block; retain the raw events but show one notification.
  for (let index = retained.length - 1; index >= 0; index--) {
    const value = retained[index];
    if (value.event === "declined") continue;
    if (
      value.event === "blocked" &&
      nextByActor.get(value.actor) === "reported"
    )
      superseded.add(index);
    nextByActor.set(value.actor, value.event);
  }
  return retained
    .filter(
      (value, index) =>
        !superseded.has(index) &&
        (value.event !== "declined" || value.actor === actor),
    )
    .map(({ actor: sender, event, ...value }) => ({
      ...value,
      own: sender === actor,
      event:
        sender === actor
          ? event
          : event === "reported"
            ? "blocked"
            : event === "report-withdrawn"
              ? "unblocked"
              : event,
    }));
}
export function latestMemberEvent(events, actor, now, acceptance) {
  const candidates = acceptance
    ? [{ event: "accepted", ...acceptance, expiresAt: null }]
    : [];
  candidates.push(
    ...memberEventsFor(events, actor, now).map(({ event, own, sentAt }) => ({
      event,
      own,
      sentAt,
      expiresAt:
        event === "declined"
          ? null
          : new Date(Date.parse(sentAt) + MEMBER_DAY_MS).toISOString(),
    })),
  );
  return candidates.reduce(
    (latest, candidate) =>
      !latest || candidate.sentAt >= latest.sentAt ? candidate : latest,
    undefined,
  );
}
const reportedMessage = z.object({
  key: z.string(),
  text: z.string().nullable(),
  sentAt: z.string().datetime().nullable(),
  reason: reportReasonSchema,
  note: z.string().nullable(),
  reportedAt: z.string().datetime(),
});
const sidebarMessage = z.object({
  text: z.string(),
  own: z.boolean(),
  sentAt: z.string().datetime(),
  expiresAt: z.string().datetime().nullable(),
  introduction: z.boolean().optional(),
});
const sidebarEvent = z.object({
  event: z.enum([
    "accepted",
    "declined",
    "blocked",
    "unblocked",
    "reported",
    "report-withdrawn",
  ]),
  own: z.boolean(),
  sentAt: z.string().datetime(),
  expiresAt: z.string().datetime().nullable(),
});
export const memberReplySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("gallery"),
    revision: z.string().uuid().nullable(),
    images: z.array(z.string().max(700000)).max(5),
    now: z.number(),
  }),
  z.object({
    kind: z.literal("message-reports"),
    reports: z.array(reportedMessage),
    now: z.number(),
  }),
  z.object({
    kind: z.literal("person-reports"),
    reports: z.array(
      z.object({
        target: z.string().min(1),
        nickname: z.string().min(1),
        reason: reportReasonSchema,
        note: z.string().nullable(),
        reportedAt: z.string().datetime(),
        messages: z.array(reportEvidenceSchema).optional(),
        legacy: z.boolean().optional(),
      }),
    ),
    nextPage: z.boolean(),
    now: z.number(),
  }),
  z.object({
    kind: z.literal("favorites"),
    people: z.array(memberProfileSchema),
    nextPage: z.boolean(),
    now: z.number(),
  }),
  z.object({
    kind: z.literal("blocked"),
    people: z.array(
      z.object({
        profile: memberProfileSchema,
        report: z
          .object({
            reason: reportReasonSchema,
            note: z.string().nullable(),
            reportedAt: z.string().datetime(),
          })
          .nullable(),
        lastMessage: sidebarMessage.optional(),
        lastEvent: sidebarEvent.optional(),
      }),
    ),
    nextPage: z.boolean(),
    now: z.number(),
  }),
  z.object({ kind: z.literal("ok"), now: z.number() }),
  z.object({
    kind: z.literal("unread"),
    count: z.number().int().nonnegative(),
    now: z.number(),
  }),
  z.object({
    kind: z.literal("profile"),
    profile: memberProfileSchema,
    reports: z.array(reportedMessage).default([]),
    now: z.number(),
  }),
  z.object({
    kind: z.literal("inbox"),
    requests: z.array(z.object({ profile: memberProfileSchema, message })),
    conversations: z.array(
      memberProfileSchema.extend({ unread: z.number().int().nonnegative() }),
    ),
    nextPage: z.boolean(),
    now: z.number(),
  }),
  z.object({
    kind: z.literal("private-chats"),
    chats: z.array(
      z.object({
        profile: memberProfileSchema,
        activityAt: z.string().datetime(),
        // With cappedUnread, the limit plus one is a saturated count.
        unread: z.number().int().nonnegative().optional(),
        lastMessage: sidebarMessage.optional(),
        lastEvent: sidebarEvent.optional(),
      }),
    ),
    nextPage: z.boolean(),
    now: z.number(),
  }),
  z.object({
    kind: z.literal("conversation"),
    profile: memberProfileSchema,
    messages: z.array(message),
    request: z
      .object({
        own: z.boolean(),
        sentAt: z.string().datetime(),
        messageKey: z.string().nullable(),
        acceptedAt: z.string().datetime().nullable(),
        declinedAt: z.string().datetime().optional(),
        retryAt: z.string().datetime().optional(),
      })
      .optional(),
    events: z.array(conversationEvent).default([]),
    reports: z.array(reportedMessage).default([]),
    blockedBy: z.boolean().default(false),
    nextPage: z.boolean(),
    now: z.number(),
  }),
]);

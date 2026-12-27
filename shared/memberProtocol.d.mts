import type { z } from "zod";
import type { MessageRetention } from "./messageRetention.mjs";
import type {
  ReportMessageReference,
  ReportEvidence,
} from "./reportDetails.mjs";
export const MEMBER_INTRODUCTION_LIMIT: number;
export const MEMBER_MESSAGE_LIMIT: number;
export const SIDEBAR_UNREAD_EXACT_LIMIT: number;
export const MEMBER_DAY_MS: number;
export const MEMBER_DECLINED_RETRY_MS: number;
export const MEMBER_INTRODUCTION_QUOTA: number;
export const MEMBER_INTRODUCTION_WINDOW_MS: number;
export const MEMBER_REACTION_KINDS: number;
type Target = { target: string | number };
export type MemberCommand =
  | ({
      action:
        | "profile"
        | "accept"
        | "decline"
        | "reopen"
        | "block"
        | "unblock"
        | "favorite"
        | "unfavorite"
        | "hide-chat";
    } & Target)
  | ({ action: "read"; keys: string[] } & Target)
  | ({ action: "conversation"; page: number } & Target)
  | ({ action: "message-reports"; keys: string[] } & Target)
  | ({ action: "react"; key: string; emoji: string } & Target)
  | ({
      action: "introduction";
      text: string;
      retention?: MessageRetention;
    } & Target)
  | ({
      action: "send";
      text: string;
      key: string;
      retention?: MessageRetention;
    } & Target)
  | ({
      action: "report";
      key: string;
      reason: "spam" | "harassment" | "sexual" | "illegal" | "other";
      note?: string;
    } & Target)
  | ({
      action: "report-person";
      key: string;
      reason: "spam" | "harassment" | "sexual" | "illegal" | "other";
      note?: string;
      messages?: ReportMessageReference[];
    } & Target)
  | { action: "inbox"; page: number }
  | {
      action: "private-chats";
      page: number;
      cappedUnread?: boolean;
      // With cappedUnread, stop following later message previews after six unread.
      pauseSaturatedPreviews?: boolean;
    }
  | { action: "blocked"; page: number }
  | { action: "person-reports"; page: number }
  | ({ action: "withdraw-person-report"; roomSlugs?: string[] } & Target)
  | { action: "favorites"; page: number }
  | { action: "prune" }
  | ({ action: "gallery" } & Target)
  | { action: "save-gallery"; revision: string | null; images: string[] }
  | { action: "unread" }
  | {
      action: "save-profile";
      bio: string;
      interests: string[];
      languages: string[];
      cityRegion: string;
      country?: string;
      openTo?: string[];
      interestedIn?: string[];
      sexualInterests?: string[];
    };
export interface MemberProfile {
  id: string;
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
  owner: boolean;
  blocked: boolean;
  favorite: boolean;
  favoritable: boolean;
  canReopen: boolean;
  pendingIntroduction: string | null;
  contact: "none" | "incoming" | "accepted" | "unavailable";
}
export interface MemberMessage {
  key: string;
  text: string;
  own: boolean;
  sentAt: string;
  expiresAt: string | null;
  // The emoji the recipient has given it.
  reactions: string[];
}
export interface MemberConversationEvent {
  key: string;
  event: "blocked" | "unblocked" | "reported" | "report-withdrawn" | "declined";
  own: boolean;
  sentAt: string;
}
export interface MemberMessageReport {
  key: string;
  text: string | null;
  sentAt: string | null;
  reason: "spam" | "harassment" | "sexual" | "illegal" | "other";
  note: string | null;
  reportedAt: string;
}
export type StoredMemberConversationEvent = Omit<
  MemberConversationEvent,
  "own"
> & {
  actor: string;
};
export function appendMemberEvent(
  events: unknown,
  actor: string,
  event: MemberConversationEvent["event"],
  now: number,
): StoredMemberConversationEvent[];
export function memberEventsFor(
  events: unknown,
  actor: string,
  now: number,
): MemberConversationEvent[];
export interface MemberLastEvent {
  event: MemberConversationEvent["event"] | "accepted";
  own: boolean;
  sentAt: string;
  expiresAt: string | null;
}
export function latestMemberEvent(
  events: unknown,
  actor: string,
  now: number,
  acceptance?: { own: boolean; sentAt: string },
): MemberLastEvent | undefined;
export type MemberReply =
  | { kind: "message-reports"; reports: MemberMessageReport[]; now: number }
  | {
      kind: "person-reports";
      reports: {
        target: string;
        nickname: string;
        reason: "spam" | "harassment" | "sexual" | "illegal" | "other";
        note: string | null;
        reportedAt: string;
        messages?: ReportEvidence[];
        legacy?: boolean;
      }[];
      nextPage: boolean;
      now: number;
    }
  | {
      kind: "favorites";
      people: MemberProfile[];
      nextPage: boolean;
      now: number;
    }
  | {
      kind: "blocked";
      people: {
        profile: MemberProfile;
        lastMessage?: Pick<
          MemberMessage,
          "text" | "own" | "sentAt" | "expiresAt"
        > & { introduction?: boolean };
        lastEvent?: MemberLastEvent;
        report: {
          reason: "spam" | "harassment" | "sexual" | "illegal" | "other";
          note: string | null;
          reportedAt: string;
        } | null;
      }[];
      nextPage: boolean;
      now: number;
    }
  | { kind: "ok"; now: number }
  | { kind: "gallery"; revision: string | null; images: string[]; now: number }
  | { kind: "unread"; count: number; now: number }
  | {
      kind: "profile";
      profile: MemberProfile;
      reports?: MemberMessageReport[];
      now: number;
    }
  | {
      kind: "inbox";
      requests: { profile: MemberProfile; message: MemberMessage }[];
      conversations: (MemberProfile & { unread: number })[];
      nextPage: boolean;
      now: number;
    }
  | {
      kind: "private-chats";
      chats: {
        profile: MemberProfile;
        activityAt: string;
        // With cappedUnread, the limit plus one means at least that many.
        unread?: number;
        lastMessage?: Pick<
          MemberMessage,
          "text" | "own" | "sentAt" | "expiresAt"
        > & { introduction?: boolean };
        lastEvent?: MemberLastEvent;
      }[];
      nextPage: boolean;
      now: number;
    }
  | {
      kind: "conversation";
      profile: MemberProfile;
      messages: MemberMessage[];
      request?: {
        own: boolean;
        sentAt: string;
        messageKey: string | null;
        acceptedAt: string | null;
        declinedAt?: string;
        retryAt?: string;
      };
      events?: MemberConversationEvent[];
      reports?: MemberMessageReport[];
      blockedBy?: boolean;
      nextPage: boolean;
      now: number;
    };
export const memberCommandSchema: z.ZodType<MemberCommand>;
export const memberProfileSchema: z.ZodType<MemberProfile>;
export const memberReplySchema: z.ZodType<MemberReply>;

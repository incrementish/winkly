import type { z } from "zod";
export const MEMBER_INTRODUCTION_LIMIT: number;
export const MEMBER_MESSAGE_LIMIT: number;
export const MEMBER_DAY_MS: number;
type Target = { target: string | number };
export type MemberCommand =
  | ({
      action:
        | "profile"
        | "follow"
        | "unfollow"
        | "accept"
        | "decline"
        | "reopen"
        | "block"
        | "unblock";
    } & Target)
  | ({ action: "read"; keys: string[] } & Target)
  | { action: "list"; direction: "following" | "followers"; page: number }
  | ({ action: "conversation"; page: number } & Target)
  | ({ action: "introduction"; text: string } & Target)
  | ({ action: "send"; text: string; key: string } & Target)
  | ({
      action: "report";
      key: string;
      reason: "spam" | "harassment" | "sexual" | "illegal" | "other";
    } & Target)
  | { action: "inbox"; page: number }
  | { action: "prune" }
  | { action: "unread" }
  | {
      action: "save-profile";
      bio: string;
      interests: string[];
      languages: string[];
      cityRegion: string;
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
  following: number;
  followers: number;
  owner: boolean;
  followed: boolean;
  blocked: boolean;
  canReopen: boolean;
  contact: "none" | "incoming" | "accepted" | "unavailable";
}
export interface MemberMessage {
  key: string;
  text: string;
  own: boolean;
  sentAt: string;
  expiresAt: string | null;
}
export type MemberReply =
  | { kind: "ok"; now: number }
  | { kind: "unread"; count: number; now: number }
  | { kind: "profile"; profile: MemberProfile; now: number }
  | { kind: "list"; profiles: MemberProfile[]; nextPage: boolean; now: number }
  | {
      kind: "inbox";
      requests: { profile: MemberProfile; message: MemberMessage }[];
      conversations: MemberProfile[];
      nextPage: boolean;
      now: number;
    }
  | {
      kind: "conversation";
      profile: MemberProfile;
      messages: MemberMessage[];
      nextPage: boolean;
      now: number;
    };
export const memberCommandSchema: z.ZodType<MemberCommand>;
export const memberProfileSchema: z.ZodType<MemberProfile>;
export const memberReplySchema: z.ZodType<MemberReply>;

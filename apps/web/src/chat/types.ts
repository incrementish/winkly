import type { Room } from "../api";
import type { Avatar } from "./avatar";
import type { DirectThread, Partner } from "./direct";
import type { Reaction } from "./reactions";
import type { Resume } from "./socket";
import type { MessageReport } from "../../../../shared/reportDetails.mjs";

export type Role = "guest" | "member" | "moderator";

export interface QueueTestSettings {
  enabled: boolean;
  ahead: number;
}

export interface Session {
  username?: string;
  guestId: string;
  nickname: string;
  role?: Role;
  avatar?: Avatar;
  // Only an account has one (see picture.ts).
  picture?: string;
  // Only when the guest said how old they are.
  age?: number;
  birthDate?: string;
  resumeSecret?: string;
  // Only for an admin: they have the testing tools, and these rooms that nobody else can enter.
  admin?: boolean;
  adminRooms?: Room[];
  queueTest?: QueueTestSettings;
  // Whether the admin uses moderator powers in the test rooms; off unless they choose it.
  actAsModerator?: boolean;
}

export interface Member {
  guestId: string;
  nickname: string;
  role?: Role;
  avatar?: Avatar;
  picture?: string;
  age?: number;
}

export interface Quote {
  id: string;
  guestId: string;
  nickname: string;
  text: string;
  avatar?: Avatar;
  picture?: string;
}

export interface ChatMessage {
  id: string;
  roomSlug: string;
  guestId: string;
  nickname: string;
  text: string;
  sentAt: string;
  activityCursor?: string;
  // Who the server says sent it; absent means an ordinary guest.
  role?: Role;
  // Test-room admins can write without moderator styling while retaining their staff identity.
  moderatorStyle?: boolean;
  avatar?: Avatar;
  picture?: string;
  // People resolved when this message was sent, including those who have since left.
  mentions?: Member[];
  // The message this one answers, as it was then.
  replyTo?: Quote;
  // Who reacted with what; absent while nobody has.
  reactions?: Reaction[];
  // The guest's place in what arrived live (see roomEvents.ts); not sent by the server.
  seq?: number;
  // The author was banned: the text and name are gone and only a placeholder is shown.
  banned?: boolean;
  // With `banned`: it is a placeholder because the message was reported, not because the author was banned.
  hidden?: boolean;
  report?: MessageReport;
}

export type ChatStatus = "idle" | "connecting" | "connected" | "reconnecting";

// How the admin's crowd of made-up people stands in a test room.
export interface CrowdState {
  roomSlug: string;
  status: "stopped" | "running" | "paused";
  role?: "guest" | "member";
  // Who is in the room now, and how many there are meant to be.
  people: number;
  target: number;
}

export interface ConnectOptions {
  humanToken?: string;
  // A moderator's signed token, in place of a nickname.
  token?: string;
  avatar?: Avatar;
  picture?: string;
  age?: number;
  birthDate?: string;
  // The ids this guest had on earlier connections (before a reload), so what they wrote is still theirs.
  previousGuestIds?: string[];
  // The identity to take over, when this is the same guest on a new page load.
  resume?: Resume;
  // What the guest had open before a reload.
  threads?: DirectThread[];
  blockedIds?: string[];
  blockedPeople?: Partner[];
  // The conversation that was open, to be open again if that person is still online.
  openGuestId?: string;
}

// What a moderator told everyone.
export interface Announcement {
  id: string;
  text: string;
  sentAt: string;
  name: string;
}

export type ActionResult =
  { ok: true } | { ok: false; error: string; retryAfterSeconds?: number };
export type AnnounceResult = ActionResult;

// Why a message can be reported; the chat-server accepts exactly these.
export const REPORT_REASONS = [
  "spam",
  "harassment",
  "sexual",
  "illegal",
  "other",
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

export type Ack =
  | {
      ok: true;
      history?: unknown;
      older?: unknown;
      activityCursor?: unknown;
      profile?: unknown;
      account?: unknown;
      queued?: boolean;
      position?: number;
    }
  | { ok: false; error: string; retryAfterMs?: number };

export function toResult(ack: Ack): ActionResult {
  if (ack.ok) return { ok: true };

  return {
    ok: false,
    error: ack.error,
    retryAfterSeconds: ack.retryAfterMs
      ? Math.ceil(ack.retryAfterMs / 1000)
      : undefined,
  };
}

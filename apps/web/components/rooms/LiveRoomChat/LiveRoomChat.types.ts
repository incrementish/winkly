import type { RoomEvent } from "../../../src/chat/roomEvents";
import type { ChatMessage, Member, Session } from "../../../src/chat/types";

type RecentVisitor = Member & { expiresAt: number };

export interface LiveRoom {
  slug: string;
  joined: boolean;
  members: Member[];
  recent: RecentVisitor[];
  messages: ChatMessage[];
  events: RoomEvent[];
  error?: string;
  recentError?: boolean;
}

export interface MultiRoomState {
  status: "connecting" | "connected" | "reconnecting" | "disconnected";
  session: Session | null;
  rooms: Record<string, LiveRoom>;
  error?: string;
}

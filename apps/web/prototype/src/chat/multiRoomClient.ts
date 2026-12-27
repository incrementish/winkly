import { io, type Socket } from "socket.io-client";

import { CHAT_SERVER_URL } from "../../../legacy/config";
import { isRecord } from "../../../legacy/isRecord";
import { playNotificationSound } from "../../../legacy/notificationSound";
import { loadSession } from "../../../legacy/session";
import {
  applyHidden,
  applyRedaction,
  mergeHistory,
  parseMessage,
  strings,
} from "../../../legacy/chat/messages";
import {
  eventsFromHistory,
  mergeEvents,
  parseRoomEvent,
  type RoomEvent,
} from "../../../legacy/chat/roomEvents";
import { parseReactions } from "../../../legacy/chat/reactions";
import { HANDSHAKE_ERRORS } from "../../../legacy/chat/reconnect";
import type { Resume } from "../../../legacy/chat/socket";
import type {
  ActionResult,
  ChatMessage,
  ConnectOptions,
  Member,
  ReportReason,
  Session,
} from "../../../legacy/chat/types";

export type RecentVisitor = Member & { expiresAt: number };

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

function isMember(value: unknown): value is Member {
  return (
    isRecord(value) &&
    typeof value.guestId === "string" &&
    typeof value.nickname === "string"
  );
}

function emptyRoom(slug: string): LiveRoom {
  return {
    slug,
    joined: false,
    members: [],
    recent: [],
    messages: [],
    events: [],
  };
}

function applyReactionUpdate(
  messages: ChatMessage[],
  value: unknown,
): ChatMessage[] {
  if (!isRecord(value) || typeof value.messageId !== "string") return messages;
  const reactions = parseReactions(value.reactions);
  return messages.map((message) =>
    message.id === value.messageId && !message.banned
      ? { ...message, reactions: reactions.length ? reactions : undefined }
      : message,
  );
}

type HistoryNotice = {
  kind: "redacted" | "hidden" | "reaction";
  value: unknown;
};

/**
 * One authenticated connection for the live rooms. The caller owns the instance
 * and must disconnect it on sign-out or unmount.
 */
export class MultiRoomClient {
  private readonly socket: Socket;
  private readonly listeners = new Set<(state: MultiRoomState) => void>();
  private resume?: Resume;
  private humanToken?: string;
  private state: MultiRoomState = {
    status: "connecting",
    session: null,
    rooms: {},
  };
  private hasConnected = false;
  private disposed = false;
  private generation = 0;
  private readonly pendingJoins = new Map<string, symbol>();
  private readonly pendingHistory = new Map<
    string,
    {
      cleared: boolean;
      notices: HistoryNotice[];
    }
  >();
  private recentTimer?: ReturnType<typeof setTimeout>;
  private readonly redactedGuests = new Map<string, Set<string>>();
  private blockedIds: Set<string> | null = null;

  constructor(nickname: string, options: ConnectOptions = {}) {
    this.resume = options.resume;
    this.humanToken = options.humanToken;
    this.socket = io(CHAT_SERVER_URL, {
      autoConnect: false,
      transports: ["polling"],
      auth: (callback) => {
        callback({
          multiRoom: true,
          ...(options.token
            ? { token: options.token }
            : {
                nickname,
                ...(options.avatar ? { avatar: options.avatar } : {}),
                ...(options.picture ? { picture: options.picture } : {}),
                ...(options.age === undefined ? {} : { age: options.age }),
                ...(options.birthDate ? { birthDate: options.birthDate } : {}),
                ...(this.humanToken ? { humanToken: this.humanToken } : {}),
              }),
          ...(this.resume
            ? {
                guestId: this.resume.guestId,
                resumeSecret: this.resume.secret,
              }
            : {}),
        });
      },
    });

    this.socket.on("session", (session: Session) => {
      if (this.disposed) return;
      this.resume = session.resumeSecret
        ? { guestId: session.guestId, secret: session.resumeSecret }
        : undefined;
      this.humanToken = undefined;
      const restore = this.hasConnected;
      this.hasConnected = true;
      this.publish({ session, error: undefined });
      if (restore) void this.restoreRooms(this.generation);
      else this.publish({ status: "connected" });
    });
    this.socket.on("connect_error", (error: Error) => {
      if (!this.disposed)
        this.publish({
          status: this.socket.active
            ? this.hasConnected
              ? "reconnecting"
              : "connecting"
            : "disconnected",
          error: HANDSHAKE_ERRORS.has(error.message)
            ? error.message
            : "connection",
        });
    });
    this.socket.on("disconnect", (reason: string) => {
      if (this.disposed) return;
      this.generation += 1;
      this.clearRecentTimer();
      const rooms = Object.fromEntries(
        Object.entries(this.state.rooms)
          .filter(([slug]) => !this.pendingJoins.has(slug))
          .map(([slug, room]) => [
            slug,
            { ...room, joined: false, members: [], recent: [] },
          ]),
      );
      this.pendingJoins.clear();
      this.pendingHistory.clear();
      this.publish({
        status: this.socket.active ? "reconnecting" : "disconnected",
        rooms,
        error: this.state.error ?? reason,
      });
    });
    this.socket.on("kicked", (notice: unknown) => {
      if (!isRecord(notice) || typeof notice.reason !== "string") return;
      if (notice.roomOnly === true) {
        this.generation += 1;
        this.pendingJoins.clear();
        this.pendingHistory.clear();
        this.redactedGuests.clear();
        this.clearRecentTimer();
        this.publish({ rooms: {}, status: "connected", error: notice.reason });
      } else {
        this.publish({ error: notice.reason });
      }
    });
    this.socket.on("room:presence", (value: unknown) => {
      if (
        !isRecord(value) ||
        typeof value.roomSlug !== "string" ||
        !Array.isArray(value.members)
      )
        return;
      const members = value.members.filter(isMember);
      this.updateRoom(value.roomSlug, (room) => ({
        ...room,
        members,
      }));
    });
    this.socket.on("room:recent", (value: unknown) => {
      if (
        !isRecord(value) ||
        typeof value.roomSlug !== "string" ||
        !Array.isArray(value.visitors)
      )
        return;
      const recent = value.visitors.filter(
        (visitor): visitor is RecentVisitor =>
          isMember(visitor) &&
          isRecord(visitor) &&
          typeof visitor.expiresAt === "number" &&
          visitor.expiresAt > Date.now(),
      );
      this.updateRoom(value.roomSlug, (room) => ({
        ...room,
        recent,
        recentError: false,
      }));
      this.scheduleRecentExpiry();
    });
    this.socket.on("room:recent:error", (value: unknown) => {
      if (!isRecord(value) || typeof value.roomSlug !== "string") return;
      this.updateRoom(value.roomSlug, (room) => ({
        ...room,
        recentError: true,
      }));
    });
    this.socket.on("message:new", (value: unknown) => {
      const message = parseMessage(value);
      if (!message) return;
      this.updateRoom(message.roomSlug, (room) => ({
        ...room,
        messages: mergeHistory(room.messages, [message], room.slug),
      }));
    });
    this.socket.on("room:event", (value: unknown) => {
      const event = parseRoomEvent(value);
      if (!event || this.redactedGuests.get(event.roomSlug)?.has(event.guestId))
        return;
      const room = this.state.rooms[event.roomSlug];
      if (
        room?.joined &&
        !room.events.some((existing) => existing.id === event.id) &&
        event.event === "joined" &&
        this.blockedIds &&
        !this.blockedIds.has(event.guestId) &&
        event.guestId !== this.state.session?.guestId &&
        !(loadSession()?.guestIds ?? []).includes(event.guestId)
      )
        void playNotificationSound({ kind: "joins" });
      this.updateRoom(event.roomSlug, (room) => ({
        ...room,
        events: mergeEvents(room.events, [event]).slice(-200),
      }));
    });
    this.socket.on("message:redacted", (value: unknown) => {
      if (!isRecord(value) || typeof value.roomSlug !== "string") return;
      const banned = strings(value.guestIds);
      banned.delete("");
      const known =
        this.redactedGuests.get(value.roomSlug) ?? new Set<string>();
      for (const id of banned) known.add(id);
      this.redactedGuests.set(value.roomSlug, known);
      this.pendingHistory
        .get(value.roomSlug)
        ?.notices.push({ kind: "redacted", value });
      this.updateRoom(value.roomSlug, (room) => ({
        ...room,
        messages: applyRedaction(room.messages, value, room.slug),
        events: room.events.filter((event) => !banned.has(event.guestId)),
      }));
    });
    this.socket.on("message:hidden", (value: unknown) => {
      if (!isRecord(value) || typeof value.roomSlug !== "string") return;
      this.pendingHistory
        .get(value.roomSlug)
        ?.notices.push({ kind: "hidden", value });
      this.updateRoom(value.roomSlug, (room) => ({
        ...room,
        messages: applyHidden(room.messages, value, room.slug),
      }));
    });
    this.socket.on("room:history:cleared", (value: unknown) => {
      if (!isRecord(value) || typeof value.roomSlug !== "string") return;
      const pending = this.pendingHistory.get(value.roomSlug);
      if (pending) {
        pending.cleared = true;
        pending.notices = [];
      }
      this.updateRoom(value.roomSlug, (room) => ({
        ...room,
        messages: [],
        events: [],
      }));
    });
    this.socket.on("reaction:update", (value: unknown) => {
      if (
        !isRecord(value) ||
        typeof value.roomSlug !== "string" ||
        typeof value.messageId !== "string"
      )
        return;
      this.pendingHistory
        .get(value.roomSlug)
        ?.notices.push({ kind: "reaction", value });
      this.updateRoom(value.roomSlug, (room) => ({
        ...room,
        messages: applyReactionUpdate(room.messages, value),
      }));
    });
  }

  subscribe(listener: (state: MultiRoomState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  connect(): void {
    if (!this.disposed) this.socket.connect();
  }

  recordActivity(): boolean {
    if (
      this.disposed ||
      !this.socket.connected ||
      !Object.values(this.state.rooms).some((room) => room.joined)
    )
      return false;
    this.socket.emit("user:activity");
    return true;
  }

  setBlockedIds(ids: string[] | null): void {
    if (!this.disposed) this.blockedIds = ids ? new Set(ids) : null;
  }

  disconnect(): void {
    this.disposed = true;
    this.generation += 1;
    this.pendingJoins.clear();
    this.pendingHistory.clear();
    this.redactedGuests.clear();
    this.clearRecentTimer();
    this.socket.disconnect();
    this.publish({ status: "disconnected", session: null, rooms: {} });
  }

  async join(slug: string): Promise<ActionResult> {
    if (this.state.status !== "connected")
      return { ok: false, error: "connection_lost" };
    const existing = this.state.rooms[slug];
    if (existing?.joined) return this.select(slug);
    if (this.pendingJoins.has(slug))
      return { ok: false, error: "join_pending" };
    const pending = Symbol(slug);
    this.pendingJoins.set(slug, pending);
    this.publish({
      rooms: { ...this.state.rooms, [slug]: existing ?? emptyRoom(slug) },
    });
    const result = await this.joinExisting(slug);
    if (this.pendingJoins.get(slug) !== pending)
      return { ok: false, error: "connection_lost" };
    this.pendingJoins.delete(slug);
    if (!result.ok) {
      if (existing) {
        this.updateRoom(slug, (room) => ({ ...room, error: result.error }));
      } else {
        const { [slug]: _removed, ...rooms } = this.state.rooms;
        this.publish({ rooms });
      }
      if (result.error === "connection_lost" && this.socket.connected) {
        this.socket.disconnect();
        this.socket.connect();
      }
    }
    return result;
  }

  async leave(slug: string): Promise<ActionResult> {
    const result = await this.request("room:leave", { slug });
    if (result.ok) {
      const { [slug]: _removed, ...rooms } = this.state.rooms;
      this.redactedGuests.delete(slug);
      this.publish({ rooms });
      this.scheduleRecentExpiry();
    }
    return result;
  }

  select(slug: string): Promise<ActionResult> {
    return this.request("room:select", { slug });
  }

  send(slug: string, text: string): Promise<ActionResult> {
    return this.request("message:send", { roomSlug: slug, text });
  }

  react(slug: string, messageId: string, emoji: string): Promise<ActionResult> {
    return this.request("reaction:toggle", {
      roomSlug: slug,
      messageId,
      emoji,
    });
  }

  reportMessages(
    slug: string,
    messageIds: string[],
    reason: ReportReason,
    note: string | undefined,
    key: string,
  ): Promise<ActionResult> {
    return this.request("message:report", {
      roomSlug: slug,
      messageIds,
      reason,
      ...(note ? { note } : {}),
      key,
    });
  }

  private async joinExisting(slug: string): Promise<ActionResult> {
    const generation = this.generation;
    const pending: {
      cleared: boolean;
      notices: HistoryNotice[];
    } = { cleared: false, notices: [] };
    this.pendingHistory.set(slug, pending);
    const answer = await this.ack("room:join", { slug });
    if (this.pendingHistory.get(slug) === pending)
      this.pendingHistory.delete(slug);
    if (this.disposed || generation !== this.generation)
      return { ok: false, error: "connection_lost" };
    if (!answer.ok) return answer;
    this.updateRoom(slug, (room) => {
      let messages = pending.cleared
        ? room.messages
        : mergeHistory(room.messages, answer.history, slug);
      const events = pending.cleared
        ? room.events
        : mergeEvents(room.events, eventsFromHistory(answer.history, slug))
            .filter(
              (event) => !this.redactedGuests.get(slug)?.has(event.guestId),
            )
            .slice(-200);
      for (const notice of pending.notices) {
        if (notice.kind === "redacted")
          messages = applyRedaction(messages, notice.value, slug);
        else if (notice.kind === "hidden")
          messages = applyHidden(messages, notice.value, slug);
        else messages = applyReactionUpdate(messages, notice.value);
      }
      return { ...room, joined: true, error: undefined, messages, events };
    });
    return { ok: true };
  }

  private async restoreRooms(generation: number): Promise<void> {
    for (const slug of Object.keys(this.state.rooms)) {
      if (
        this.disposed ||
        !this.socket.connected ||
        this.generation !== generation
      )
        return;
      const result = await this.joinExisting(slug);
      if (this.generation !== generation) return;
      if (!result.ok)
        this.updateRoom(slug, (room) => ({ ...room, error: result.error }));
    }
    if (
      !this.disposed &&
      this.socket.connected &&
      this.generation === generation
    )
      this.publish({ status: "connected" });
  }

  private async request(event: string, payload: object): Promise<ActionResult> {
    if (this.state.status !== "connected")
      return { ok: false, error: "connection_lost" };
    const answer = await this.ack(event, payload);
    return answer.ok ? { ok: true } : answer;
  }

  private async ack(
    event: string,
    payload: object,
  ): Promise<
    | { ok: true; history?: unknown }
    | { ok: false; error: string; retryAfterSeconds?: number }
  > {
    if (!this.socket.connected) return { ok: false, error: "connection_lost" };
    try {
      const value: unknown = await this.socket
        .timeout(10_000)
        .emitWithAck(event, payload);
      if (!isRecord(value) || typeof value.ok !== "boolean")
        return { ok: false, error: "invalid_response" };
      if (value.ok) return { ok: true, history: value.history };
      if (typeof value.error !== "string")
        return { ok: false, error: "invalid_response" };
      return {
        ok: false,
        error: value.error,
        ...(typeof value.retryAfterMs === "number"
          ? { retryAfterSeconds: Math.ceil(value.retryAfterMs / 1000) }
          : {}),
      };
    } catch {
      return { ok: false, error: "connection_lost" };
    }
  }

  private updateRoom(slug: string, update: (room: LiveRoom) => LiveRoom): void {
    const room = this.state.rooms[slug];
    if (!room || this.disposed) return;
    this.publish({ rooms: { ...this.state.rooms, [slug]: update(room) } });
  }

  private publish(update: Partial<MultiRoomState>): void {
    this.state = { ...this.state, ...update };
    for (const listener of this.listeners) listener(this.state);
  }

  private clearRecentTimer(): void {
    clearTimeout(this.recentTimer);
    this.recentTimer = undefined;
  }

  private scheduleRecentExpiry(): void {
    this.clearRecentTimer();
    const expiry = Math.min(
      ...Object.values(this.state.rooms).flatMap((room) =>
        room.recent.map((visitor) => visitor.expiresAt),
      ),
    );
    if (!Number.isFinite(expiry)) return;
    this.recentTimer = setTimeout(
      () => {
        const rooms = Object.fromEntries(
          Object.entries(this.state.rooms).map(([slug, room]) => [
            slug,
            {
              ...room,
              recent: room.recent.filter(
                (visitor) => visitor.expiresAt > Date.now(),
              ),
            },
          ]),
        );
        this.publish({ rooms });
        this.scheduleRecentExpiry();
      },
      Math.max(1, expiry - Date.now()),
    );
  }
}

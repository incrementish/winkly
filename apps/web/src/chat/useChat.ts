import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useDirectChat } from "./useDirectChat";
import { useChatProfile } from "./useChatProfile";
import { useRoomActivity } from "./useRoomActivity";
import { useTyping } from "./useTyping";
import { playNotificationSound } from "../notificationSound";
import { parseDirectMessage } from "./direct";
import { TYPING_EVENT } from "../../../../shared/chatProtocol.mjs";
import { SIDEBAR_UNREAD_EXACT_LIMIT } from "../../../../shared/memberProtocol.mjs";
import {
  AccountError,
  parseAccountSession,
  type PasswordClaim,
  type Room,
} from "../api";
import {
  eventsFromHistory,
  mergeEvents,
  parseRoomEvent,
  type RoomEvent,
} from "./roomEvents";
import { isRecord } from "../isRecord";
import { parseAge } from "../profile";
import { MAX_GUEST_IDS } from "../session";
import type { Avatar } from "./avatar";
import {
  applyHidden,
  applyRedaction,
  MAX_MESSAGES,
  mergeHistory,
  parseActivityCursor,
  parseAnnouncement,
  placePage,
  strings,
} from "./messages";
import { parseReactions, type Reaction } from "./reactions";
import {
  DEFAULT_RECONNECT_DELAYS_MS,
  DELIBERATE_DISCONNECTS,
  HANDSHAKE_ERRORS,
  PERMANENT_ERRORS,
  waitOrWake,
} from "./reconnect";
import {
  createSocket as defaultCreateSocket,
  type ChatSocket,
  type CreateSocket,
  type Resume,
} from "./socket";
import {
  toResult,
  type Ack,
  type ActionResult,
  type Announcement,
  type AnnounceResult,
  type ChatMessage,
  type ChatStatus,
  type ConnectOptions,
  type CrowdState,
  type Member,
  type ReportReason,
  type Session,
} from "./types";

export type { Avatar } from "./avatar";
export type {
  DirectEntry,
  DirectMessage,
  DirectStatus,
  DirectThread,
  Partner,
} from "./direct";

export type {
  ActionResult,
  AnnounceResult,
  Announcement,
  ChatMessage,
  ChatStatus,
  ConnectOptions,
  Member,
  Role,
  Session,
} from "./types";
export { DEFAULT_RECONNECT_DELAYS_MS } from "./reconnect";

type DropHandler = (reason: string) => void;

export type RoomActivityRequest = { slug: string; cursor: string | null };
export type RoomActivityResult =
  | {
      ok: true;
      rooms: { slug: string; unread: number; lastActivityAt?: string }[];
    }
  | { ok: false; error: string };

const MAX_ROOM_EVENTS = 200;
// How long reactions that arrive close together wait to be drawn together.
const REACTION_BATCH_MS = 400;
const NO_HISTORY = { older: 0, paged: false };

export function useChat(
  createSocket: CreateSocket = defaultCreateSocket,
  options: {
    reconnectDelaysMs?: number[];
    isRoomMuted?: (slug: string) => boolean;
  } = {},
) {
  const socketRef = useRef<ChatSocket | null>(null);
  const roomRef = useRef<string | null>(null);
  const queueTargetRef = useRef<string | null>(null);
  const queueCancelledRef = useRef(false);
  const joiningRoomRef = useRef<string | null>(null);
  const [queue, setQueue] = useState<{
    roomSlug: string;
    position: number;
  } | null>(null);
  // Proof that a moderator signed in, kept so a dropped connection can be restored without asking again.
  const tokenRef = useRef<string | null>(null);
  // Lets a new connection (a dropped one restored, or a reloaded page) be the same guest as the one before it.
  const resumeRef = useRef<Resume | null>(null);
  // Which room the last list of people was for, so a different room's list is not mistaken for people leaving.
  // Bumped to cancel a reconnect loop in progress.
  const reconnectRunRef = useRef(0);
  const reconnectAbortRef = useRef<AbortController | null>(null);
  const reconnectingRef = useRef(false);
  const delaysRef = useRef(
    options.reconnectDelaysMs ?? DEFAULT_RECONNECT_DELAYS_MS,
  );
  const isRoomMutedRef = useRef(options.isRoomMuted);
  isRoomMutedRef.current = options.isRoomMuted;

  const [status, setStatus] = useState<ChatStatus>("idle");
  const [session, setSession] = useState<Session | null>(null);
  // The server issues a new guest id per connection, so earlier messages stay recognisable as ours.
  const [ownGuestIds, setOwnGuestIds] = useState<string[]>([]);
  const ownGuestIdsRef = useRef<string[]>([]);
  const [roomSlug, setRoomSlug] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  // What the server still remembers from before the messages here, and whether any of it has been fetched.
  const [messageHistory, setMessageHistory] = useState(NO_HISTORY);
  // The connection older messages are being fetched over; an answer lost with it must not block the next one.
  const loadingOlderRef = useRef<object | null>(null);
  const [roomCheckpoint, setRoomCheckpoint] = useState<{
    roomSlug: string;
    cursor: string | null;
  } | null>(null);
  const [roomEvents, setRoomEvents] = useState<RoomEvent[]>([]);
  // Counts what arrives live, so messages and events can be put in the order they came.
  const arrivalRef = useRef(0);
  // Guests banned while here: nothing about them is announced.
  const bannedGuestIdsRef = useRef(new Set<string>());
  const knownRoomEventIds = useRef(new Set<string>());
  const idleWarningSounded = useRef(false);
  const membersRef = useRef<Member[]>([]);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [announcements, setAnnouncements] = useState<
    (Announcement & { roomSlug: string })[]
  >([]);
  // Only an admin in a test room is told of this.
  const [crowd, setCrowd] = useState<CrowdState | null>(null);
  // How many are in each test room, the people who are not there too; what the list of rooms shows.
  const [adminCounts, setAdminCounts] = useState<Record<string, number>>({});
  const [adminPeople, setAdminPeople] = useState<Record<string, Member[]>>({});
  // When the server will disconnect the guest for doing nothing, once it has warned them.
  const [idleDeadline, setIdleDeadline] = useState<number | null>(null);
  // The server repeats the latest announcement on every connection; one that was dismissed must not return.
  const dismissedAnnouncementRef = useRef<string | null>(null);
  // Holds a translation key under `errors.` (a server error code, "connection" or "connection_lost").
  const [error, setError] = useState<string | null>(null);
  // How long the server said to wait after refusing a message, rounded up to whole seconds.
  const [retryAfterSeconds, setRetryAfterSeconds] = useState<number | null>(
    null,
  );

  const emitWithAck = useCallback(
    (event: string, payload?: unknown): Promise<Ack> => {
      const socket = socketRef.current;

      if (!socket || reconnectingRef.current) {
        return Promise.resolve({ ok: false, error: "connection_lost" });
      }

      return new Promise((resolve) => socket.emit(event, payload, resolve));
    },
    [],
  );
  const requestRoomActivity = useCallback(
    (rooms: RoomActivityRequest[]): Promise<RoomActivityResult> => {
      const socket = socketRef.current;
      if (!socket || reconnectingRef.current)
        return Promise.resolve({ ok: false, error: "connection_lost" });
      return new Promise((resolve) => {
        let settled = false;
        const finish = (result: RoomActivityResult) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(result);
        };
        const timer = setTimeout(
          () => finish({ ok: false, error: "connection_lost" }),
          10_000,
        );
        socket.emit("room:activity", { rooms }, (response: unknown) => {
          if (socketRef.current !== socket) {
            finish({ ok: false, error: "connection_lost" });
            return;
          }
          if (!isRecord(response) || typeof response.ok !== "boolean") {
            finish({ ok: false, error: "unavailable" });
            return;
          }
          if (!response.ok) {
            finish({
              ok: false,
              error:
                typeof response.error === "string"
                  ? response.error
                  : "unavailable",
            });
            return;
          }
          if (
            !Array.isArray(response.rooms) ||
            response.rooms.length !== rooms.length
          ) {
            finish({ ok: false, error: "unavailable" });
            return;
          }
          const parsed: {
            slug: string;
            unread: number;
            lastActivityAt?: string;
          }[] = [];
          for (const [index, room] of response.rooms.entries()) {
            if (
              !isRecord(room) ||
              typeof room.slug !== "string" ||
              room.slug !== rooms[index]?.slug ||
              typeof room.unread !== "number" ||
              !Number.isInteger(room.unread) ||
              room.unread < 0 ||
              room.unread > SIDEBAR_UNREAD_EXACT_LIMIT + 1 ||
              (room.lastActivityAt !== undefined &&
                (typeof room.lastActivityAt !== "string" ||
                  !Number.isFinite(Date.parse(room.lastActivityAt))))
            ) {
              finish({ ok: false, error: "unavailable" });
              return;
            }
            parsed.push({
              slug: room.slug,
              unread: room.unread,
              ...(typeof room.lastActivityAt === "string"
                ? { lastActivityAt: room.lastActivityAt }
                : {}),
            });
          }
          finish({ ok: true, rooms: parsed });
        });
      });
    },
    [],
  );
  useRoomActivity(() => {
    if (!roomRef.current || !socketRef.current || reconnectingRef.current)
      return false;
    socketRef.current.emit("user:activity");
    return true;
  });

  // What an answer to a message or a reaction does to the error shown. It stays until the answer comes: clearing it first
  // and showing it again makes the box under the messages shrink and grow, which moves the chat.
  const settle = useCallback((ack: Ack) => {
    if (ack.ok) {
      setError(null);
      setRetryAfterSeconds(null);
      return;
    }

    setError(ack.error);
    setRetryAfterSeconds(
      ack.retryAfterMs ? Math.ceil(ack.retryAfterMs / 1000) : null,
    );
  }, []);

  const {
    direct,
    getBlockedGuestIds,
    restoreDirect,
    resetDirect,
    resetDirectRoom,
    rejectDirectRestore,
    restoreDirectSession,
    applyDirectPresence,
    receiveDirect,
    receiveDirectPresence,
    receiveDirectReaction,
    receiveDirectBlock,
    redactDirectMessages,
  } = useDirectChat({ emitWithAck, settle, membersRef, ownGuestIdsRef });

  const typing = useTyping({
    socketRef,
    roomRef,
    ownGuestIdsRef,
    getBlockedGuestIds,
  });
  const {
    receive: receiveTyping,
    reset: resetTyping,
    clearWriter: clearTypingWriter,
  } = typing;

  const { getConnectionProfile, rememberConnectionProfile, updateProfile } =
    useChatProfile({ emitWithAck, setSession });

  // The wait counts down, and the error goes when it is over.
  useEffect(() => {
    if (error !== "rate_limited" || !retryAfterSeconds) return;

    const timer = setTimeout(() => {
      if (retryAfterSeconds > 1) {
        setRetryAfterSeconds(retryAfterSeconds - 1);
      } else {
        setError(null);
        setRetryAfterSeconds(null);
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [error, retryAfterSeconds]);

  useEffect(() => {
    delaysRef.current =
      options.reconnectDelaysMs ?? DEFAULT_RECONNECT_DELAYS_MS;
  }, [options.reconnectDelaysMs]);

  useEffect(() => {
    membersRef.current = members;
  }, [members]);

  // The events known so far with these added; the same one can come both live and in the history.
  const addRoomEvents = useCallback(
    (added: RoomEvent[], notify = false) => {
      const shown = added.filter(
        (event) =>
          !bannedGuestIdsRef.current.has(event.guestId) &&
          !getBlockedGuestIds().includes(event.guestId),
      );
      if (shown.length === 0) return;

      for (const event of shown) {
        const known = knownRoomEventIds.current;
        if (known.has(event.id)) continue;
        known.add(event.id);
        if (known.size > MAX_ROOM_EVENTS)
          known.delete(known.values().next().value!);
        if (
          notify &&
          !(roomRef.current && isRoomMutedRef.current?.(roomRef.current)) &&
          event.event === "joined" &&
          !ownGuestIdsRef.current.includes(event.guestId)
        )
          void playNotificationSound({ kind: "joins" });
      }
      setRoomEvents((previous) =>
        mergeEvents(previous, shown).slice(-MAX_ROOM_EVENTS),
      );
    },
    [getBlockedGuestIds],
  );

  const resetRoom = useCallback(() => {
    roomRef.current = null;
    resetTyping();
    resetDirectRoom();
    bannedGuestIdsRef.current = new Set();
    knownRoomEventIds.current.clear();
    idleWarningSounded.current = false;
    setRoomSlug(null);
    setMembers([]);
    setMessages([]);
    setMessageHistory(NO_HISTORY);
    loadingOlderRef.current = null;
    setRoomCheckpoint(null);
    setAnnouncements([]);
    setRoomEvents([]);
  }, [resetDirectRoom, resetTyping]);

  const resetQueue = useCallback(() => {
    queueTargetRef.current = null;
    joiningRoomRef.current = null;
    setQueue(null);
  }, []);

  // Adds the latest page of the room's history, which arrives on joining and again after reconnecting.
  const receiveLatest = useCallback(
    (slug: string, history: unknown, older: unknown) => {
      const here = messagesRef.current.filter(
        (message) => message.roomSlug === slug,
      );
      const page = placePage(here, history, older);
      addRoomEvents(eventsFromHistory(history, slug));
      setMessages((existing) =>
        mergeHistory(
          page.keep
            ? existing.filter((message) => message.roomSlug === slug)
            : [],
          history,
          slug,
        ),
      );
      setMessageHistory((previous) => ({
        older: page.older,
        paged: page.keep && here.length > 0 && previous.paged,
      }));
    },
    [addRoomEvents],
  );

  const finishJoin = useCallback(
    (slug: string, history: unknown, cursor: unknown, older: unknown) => {
      roomRef.current = slug;
      resetQueue();
      setRoomEvents((existing) =>
        existing.filter((event) => event.roomSlug === slug),
      );
      setAnnouncements((existing) =>
        existing.filter((item) => item.roomSlug === slug),
      );
      receiveLatest(slug, history, older);
      const parsed = cursor === null ? null : parseActivityCursor(cursor);
      setRoomCheckpoint(
        parsed === undefined ? null : { roomSlug: slug, cursor: parsed },
      );
      setRoomSlug(slug);
    },
    [receiveLatest, resetQueue],
  );

  const cancelReconnect = useCallback(() => {
    reconnectRunRef.current += 1;
    reconnectAbortRef.current?.abort();
    reconnectAbortRef.current = null;
    reconnectingRef.current = false;
  }, []);

  // Drops the current socket without its disconnect handler treating that as a lost connection.
  const closeSocket = useCallback(() => {
    const socket = socketRef.current;
    socketRef.current = null;
    socket?.disconnect();
    resetTyping();
    resetQueue();
  }, [resetQueue, resetTyping]);

  const resetConnection = useCallback(() => {
    setStatus("idle");
    setSession(null);
    setAnnouncement(null);
    setCrowd(null);
    setAdminCounts({});
    setAdminPeople({});
    setIdleDeadline(null);
    resetDirect();
    resetRoom();
  }, [resetDirect, resetRoom]);

  // Resolves with null once the server has accepted the guest, or with the reason it was not.
  const openSocket = useCallback(
    (
      nickname: string,
      onDrop: DropHandler,
      humanToken?: string,
    ): Promise<string | null> => {
      const token = tokenRef.current;
      const { avatar, picture, age, birthDate } = getConnectionProfile();
      const resume = resumeRef.current;
      // Trailing arguments that are not needed are left off, so a plain guest's call is just the nickname.
      const args: [
        string,
        string?,
        Avatar?,
        Resume?,
        number?,
        string?,
        string?,
        string?,
      ] = [
        nickname,
        token ?? undefined,
        avatar ?? undefined,
        resume ?? undefined,
        age ?? undefined,
        picture ?? undefined,
        birthDate ?? undefined,
        humanToken,
      ];
      while (args.length > 1 && args[args.length - 1] === undefined) args.pop();
      const socket = createSocket(...args);
      socketRef.current = socket;
      socket.on("profile:age", (payload: unknown) => {
        if (socketRef.current !== socket || !isRecord(payload)) return;
        const age = parseAge(payload.age);
        setSession((current) => (current ? { ...current, age } : current));
      });
      const isCurrent = () => socketRef.current === socket;

      socket.on(TYPING_EVENT, (value: unknown) => {
        if (isCurrent()) receiveTyping(value);
      });

      return new Promise((resolve) => {
        socket.on("session", (next: Session) => {
          if (!isCurrent()) return;
          // Same guest as before: whoever they were talking to saw them leave and come back.
          restoreDirectSession(next.guestId, resume?.guestId === next.guestId);
          // Each connection gets a new secret; this is the one the next connection has to present.
          resumeRef.current = next.resumeSecret
            ? { guestId: next.guestId, secret: next.resumeSecret }
            : null;
          // The server forgets who was blocked when a connection ends, so a new one is told again.
          for (const guestId of getBlockedGuestIds()) {
            socket.emit("dm:block", { guestId });
          }
          setSession(next);
          if (!ownGuestIdsRef.current.includes(next.guestId)) {
            ownGuestIdsRef.current = [
              ...ownGuestIdsRef.current,
              next.guestId,
            ].slice(-MAX_GUEST_IDS);
          }
          setOwnGuestIds(ownGuestIdsRef.current);
          resolve(null);
        });

        socket.on("connect_error", (cause: Error) => {
          if (!isCurrent()) return;
          closeSocket();
          resolve(
            HANDSHAKE_ERRORS.has(cause.message) ? cause.message : "connection",
          );
        });

        socket.on("room:queue", (value: unknown) => {
          if (
            !isCurrent() ||
            !isRecord(value) ||
            queueCancelledRef.current ||
            value.roomSlug !== queueTargetRef.current ||
            typeof value.position !== "number" ||
            !Number.isSafeInteger(value.position) ||
            value.position < 1
          )
            return;
          setQueue({
            roomSlug: value.roomSlug as string,
            position: value.position,
          });
        });

        socket.on("room:joining", (value: unknown) => {
          if (
            !isCurrent() ||
            !isRecord(value) ||
            typeof value.roomSlug !== "string" ||
            value.roomSlug !== queueTargetRef.current
          )
            return;
          joiningRoomRef.current = value.roomSlug;
          roomRef.current = value.roomSlug;
          setQueue(null);
        });

        socket.on("room:joined", (value: unknown) => {
          if (
            !isCurrent() ||
            !isRecord(value) ||
            typeof value.roomSlug !== "string" ||
            value.roomSlug !== joiningRoomRef.current
          )
            return;
          finishJoin(
            value.roomSlug,
            value.history,
            value.activityCursor,
            value.older,
          );
        });

        socket.on("room:queue:error", (value: unknown) => {
          if (
            !isCurrent() ||
            !isRecord(value) ||
            value.roomSlug !== queueTargetRef.current ||
            typeof value.error !== "string"
          )
            return;
          resetQueue();
          setError(value.error);
        });

        socket.on(
          "room:presence",
          (presence: { roomSlug: string; members: Member[] }) => {
            if (isCurrent() && presence.roomSlug === roomRef.current) {
              setMembers(presence.members);

              applyDirectPresence(presence.members);
            }
          },
        );

        socket.on("message:new", (message: ChatMessage) => {
          if (isCurrent() && message.roomSlug === roomRef.current) {
            clearTypingWriter(message.guestId, { roomSlug: message.roomSlug });
            const live = { ...message, seq: ++arrivalRef.current };
            // Already known, e.g. it came with the history or was since replaced by a placeholder.
            setMessages((previous) =>
              previous.some((known) => known.id === message.id)
                ? previous
                : [...previous, live].slice(-MAX_MESSAGES),
            );
          }
        });

        socket.on("room:history:cleared", (value: unknown) => {
          if (
            !isCurrent() ||
            !isRecord(value) ||
            typeof value.roomSlug !== "string" ||
            value.roomSlug !== roomRef.current
          )
            return;
          knownRoomEventIds.current.clear();
          setMessages([]);
          setMessageHistory(NO_HISTORY);
          setRoomCheckpoint({ roomSlug: value.roomSlug, cursor: null });
          setRoomEvents([]);
        });

        socket.on("crowd:state", (next: CrowdState) => {
          if (isCurrent()) setCrowd(next);
        });

        socket.on("admin:rooms", (next: { rooms: Room[] }) => {
          if (!isCurrent()) return;
          setSession((previous) => {
            if (!previous?.admin) return previous;
            return { ...previous, adminRooms: next.rooms };
          });
        });

        socket.on(
          "admin:people",
          (next: { roomSlug: string; members: Member[] }) => {
            if (isCurrent())
              setAdminPeople((previous) => ({
                ...previous,
                [next.roomSlug]: next.members,
              }));
          },
        );

        socket.on("admin:moderator:state", (next: unknown) => {
          if (!isCurrent() || !isRecord(next)) return;
          const enabled = next.enabled === true;
          setSession((previous) =>
            previous?.admin
              ? { ...previous, actAsModerator: enabled }
              : previous,
          );
        });

        socket.on("admin:queue:state", (next: unknown) => {
          if (
            !isCurrent() ||
            !isRecord(next) ||
            typeof next.enabled !== "boolean" ||
            typeof next.ahead !== "number" ||
            !Number.isSafeInteger(next.ahead) ||
            next.ahead < 0 ||
            next.ahead > 1000
          )
            return;
          const queueTest = { enabled: next.enabled, ahead: next.ahead };
          setSession((previous) =>
            previous?.admin ? { ...previous, queueTest } : previous,
          );
        });

        socket.on(
          "admin:count",
          (next: { roomSlug: string; count: number }) => {
            if (isCurrent()) {
              setAdminCounts((previous) => ({
                ...previous,
                [next.roomSlug]: next.count,
              }));
            }
          },
        );

        socket.on("announcement:new", (value: unknown) => {
          const next = parseAnnouncement(value);

          if (!isCurrent() || !next) return;
          const currentRoom = roomRef.current;
          if (currentRoom) {
            setAnnouncements((previous) =>
              previous.some((known) => known.id === next.id)
                ? previous
                : [...previous, { ...next, roomSlug: currentRoom }].slice(
                    -MAX_MESSAGES,
                  ),
            );
          }

          if (next.id !== dismissedAnnouncementRef.current) {
            setAnnouncement(next);
          }
        });

        socket.on("dm:new", (value: unknown) => {
          if (!isCurrent()) return;
          receiveDirect(value);
          const message = parseDirectMessage(value);
          if (message && ownGuestIdsRef.current.includes(message.toGuestId))
            clearTypingWriter(message.fromGuestId, {
              toGuestId: message.toGuestId,
            });
        });

        socket.on("dm:presence", (value: unknown) => {
          if (isCurrent()) receiveDirectPresence(value);
        });

        socket.on("dm:redacted", (value: unknown) => {
          if (isCurrent()) redactDirectMessages(value);
        });

        socket.on("room:event", (value: unknown) => {
          const event = parseRoomEvent(value);
          if (!isCurrent() || !event || event.roomSlug !== roomRef.current) {
            return;
          }

          addRoomEvents([{ ...event, seq: ++arrivalRef.current }], true);
        });

        socket.on("idle:warning", (value: unknown) => {
          const remaining = isRecord(value) ? Number(value.remainingMs) : NaN;
          if (!isCurrent() || !(remaining > 0)) return;

          if (!idleWarningSounded.current)
            void playNotificationSound({ kind: "warnings" });
          idleWarningSounded.current = true;
          setIdleDeadline(Date.now() + remaining);
        });

        // The guest did something, so the disconnect is a full wait away again.
        socket.on("idle:cleared", () => {
          if (isCurrent()) {
            idleWarningSounded.current = false;
            setIdleDeadline(null);
          }
        });

        socket.on("dm:reaction", (value: unknown) => {
          if (isCurrent()) receiveDirectReaction(value);
        });

        socket.on("dm:blocked", (value: unknown) => {
          if (isCurrent()) receiveDirectBlock(value, true);
        });

        socket.on("dm:unblocked", (value: unknown) => {
          if (isCurrent()) receiveDirectBlock(value, false);
        });

        socket.on("message:redacted", (notice: unknown) => {
          if (!isCurrent()) return;
          redactDirectMessages(notice);
          // Their name goes from the messages, so it must not stay in the lines about them coming and going.
          const banned = strings(isRecord(notice) ? notice.guestIds : []);
          banned.delete("");
          if (banned.size > 0) {
            for (const id of banned) bannedGuestIdsRef.current.add(id);
            setRoomEvents((previous) =>
              previous.filter((event) => !banned.has(event.guestId)),
            );
          }
          setMessages((previous) =>
            applyRedaction(previous, notice, roomRef.current),
          );
        });

        // Enough people reported a message, so the server hid it for everybody.
        socket.on("message:hidden", (notice: unknown) => {
          if (!isCurrent()) return;
          setMessages((previous) =>
            applyHidden(previous, notice, roomRef.current),
          );
        });

        // In a busy room reactions come many times a second, and each would draw the room again. The first is applied at once,
        // and those that follow within a moment are applied together when it is over.
        const pendingReactions = new Map<string, Reaction[]>();
        let reactionWindow: ReturnType<typeof setTimeout> | undefined;
        const flushReactions = () => {
          if (!isCurrent() || pendingReactions.size === 0) return;

          const batch = new Map(pendingReactions);
          pendingReactions.clear();
          setMessages((previous) =>
            previous.map((message) => {
              const reactions = batch.get(message.id);

              return reactions && !message.banned
                ? {
                    ...message,
                    reactions: reactions.length ? reactions : undefined,
                  }
                : message;
            }),
          );
        };
        const queueReaction = (messageId: string, reactions: Reaction[]) => {
          pendingReactions.set(messageId, reactions);
          if (reactionWindow !== undefined) return;

          flushReactions();
          reactionWindow = setTimeout(() => {
            reactionWindow = undefined;
            flushReactions();
          }, REACTION_BATCH_MS);
        };

        socket.on("reaction:update", (update: unknown) => {
          if (!isCurrent() || !isRecord(update)) return;
          const { messageId } = update;
          if (
            typeof messageId !== "string" ||
            update.roomSlug !== roomRef.current
          ) {
            return;
          }

          queueReaction(messageId, parseReactions(update.reactions));
        });

        socket.on(
          "kicked",
          (payload: { reason: string; roomOnly?: boolean }) => {
            if (!isCurrent()) return;
            void playNotificationSound({ kind: "warnings" });
            setIdleDeadline(null);
            if (payload.roomOnly) {
              resetQueue();
              resetRoom();
            }
            setError(payload.reason);
          },
        );

        socket.on("disconnect", (reason: string) => {
          if (!isCurrent()) return;
          resetTyping();
          setIdleDeadline(null);
          socketRef.current = null;
          resetQueue();
          onDrop(reason);
        });
      });
    },
    [
      addRoomEvents,
      applyDirectPresence,
      clearTypingWriter,
      closeSocket,
      createSocket,
      finishJoin,
      getBlockedGuestIds,
      getConnectionProfile,
      receiveTyping,
      resetTyping,
      receiveDirect,
      receiveDirectPresence,
      receiveDirectBlock,
      receiveDirectReaction,
      redactDirectMessages,
      restoreDirectSession,
      resetQueue,
      resetRoom,
    ],
  );

  // Guests get a new identity on every connection, so recovering means connecting again and rejoining the room.
  const reconnect = useCallback(
    async (nickname: string, onDrop: DropHandler): Promise<void> => {
      cancelReconnect();
      const controller = new AbortController();
      reconnectAbortRef.current = controller;
      const run = reconnectRunRef.current;
      const cancelled = () => reconnectRunRef.current !== run;

      reconnectingRef.current = true;
      setStatus("reconnecting");

      const giveUp = (reason: string) => {
        reconnectingRef.current = false;
        resetConnection();
        setError(reason);
      };

      for (const delay of delaysRef.current) {
        await waitOrWake(delay, controller.signal);
        if (cancelled()) return;

        const failure = await openSocket(nickname, onDrop);
        if (cancelled()) return;

        if (failure === null) {
          reconnectingRef.current = false;
          setStatus("connected");

          const slug = roomRef.current;
          if (!slug) return;

          const ack = await emitWithAck("room:join", {
            slug,
            includeActivity: true,
          });
          if (cancelled()) return;

          if (!ack.ok) {
            resetRoom();
            setError(ack.error);
          } else {
            receiveLatest(slug, ack.history, ack.older);
            const parsed =
              ack.activityCursor === null
                ? null
                : parseActivityCursor(ack.activityCursor);
            setRoomCheckpoint(
              parsed === undefined ? null : { roomSlug: slug, cursor: parsed },
            );
          }
          return;
        }

        if (PERMANENT_ERRORS.has(failure)) return giveUp(failure);
      }

      giveUp("connection_lost");
    },
    [
      cancelReconnect,
      emitWithAck,
      openSocket,
      receiveLatest,
      resetConnection,
      resetRoom,
    ],
  );

  const handleDrop = useCallback(
    function handleDrop(reason: string) {
      const { nickname } = getConnectionProfile();

      // Nothing to recover when the guest was only browsing the lobby.
      if (!DELIBERATE_DISCONNECTS.has(reason) && roomRef.current && nickname) {
        void reconnect(nickname, handleDrop);
        return;
      }

      resetConnection();
    },
    [getConnectionProfile, reconnect, resetConnection],
  );

  const connect = useCallback(
    async (
      nickname: string,
      options: ConnectOptions = {},
    ): Promise<boolean> => {
      const { token, previousGuestIds = [], resume } = options;

      cancelReconnect();
      closeSocket();
      setError(null);
      resumeRef.current = resume ?? null;
      ownGuestIdsRef.current = previousGuestIds;
      setOwnGuestIds(previousGuestIds);
      restoreDirect(options);
      setStatus("connecting");
      rememberConnectionProfile(nickname, options);
      tokenRef.current = token ?? null;

      const failure = await openSocket(
        nickname,
        handleDrop,
        options.humanToken,
      );

      if (failure) {
        setStatus("idle");
        setError(failure);
        return false;
      }

      setStatus("connected");
      return true;
    },
    [
      cancelReconnect,
      closeSocket,
      handleDrop,
      openSocket,
      rememberConnectionProfile,
      restoreDirect,
    ],
  );

  const joinRoom = useCallback(
    async (
      slug: string,
      commit?: (update: () => void) => void,
    ): Promise<ActionResult> => {
      setError(null);
      queueTargetRef.current = slug;
      queueCancelledRef.current = false;
      const socket = socketRef.current;
      let ack = await emitWithAck("room:join", { slug, includeActivity: true });
      if (!ack.ok && ack.error === "room_full" && socketRef.current === socket)
        ack = await emitWithAck("room:queue:join", {
          slug,
          includeActivity: true,
        });
      if (socketRef.current !== socket)
        return { ok: false, error: "connection_lost" };

      if (!ack.ok) {
        resetQueue();
        setError(ack.error);
        // Whatever was restored for that room has nowhere to go.
        rejectDirectRestore();
        return { ok: false, error: ack.error };
      }

      if (ack.queued) {
        if (queueTargetRef.current === slug && !queueCancelledRef.current)
          setQueue(
            (previous) =>
              previous ?? { roomSlug: slug, position: ack.position ?? 1 },
          );
        return { ok: true };
      }

      const update = () =>
        finishJoin(slug, ack.history, ack.activityCursor, ack.older);
      if (commit) commit(update);
      else update();
      return { ok: true };
    },
    [emitWithAck, finishJoin, rejectDirectRestore, resetQueue],
  );

  const cancelQueue = useCallback(async () => {
    const target = queueTargetRef.current;
    queueCancelledRef.current = true;
    setQueue(null);
    await emitWithAck("room:queue:leave");
    if (queueTargetRef.current === target) queueTargetRef.current = null;
  }, [emitWithAck]);

  const disconnect = useCallback(() => {
    cancelReconnect();
    closeSocket();
    resetConnection();
  }, [cancelReconnect, closeSocket, resetConnection]);

  const leaveRoom = useCallback(async (): Promise<void> => {
    // There is no connection to leave from while reconnecting, so just stop trying.
    if (reconnectingRef.current) {
      disconnect();
      return;
    }

    cancelReconnect();
    await emitWithAck("room:leave");
    resetRoom();
  }, [cancelReconnect, disconnect, emitWithAck, resetRoom]);

  const sendMessage = useCallback(
    async (text: string, replyTo?: string): Promise<boolean> => {
      const ack = await emitWithAck("message:send", {
        text,
        ...(replyTo ? { replyTo } : {}),
      });

      settle(ack);
      return ack.ok;
    },
    [emitWithAck, settle],
  );

  // Fetches the messages from before the oldest one here.
  const loadOlder = useCallback(async (): Promise<void> => {
    const slug = roomRef.current;
    const socket = socketRef.current;
    const before = messagesRef.current[0]?.id;
    if (!slug || !socket || !before || loadingOlderRef.current === socket)
      return;

    loadingOlderRef.current = socket;
    const ack = await emitWithAck("history:older", { before });
    if (loadingOlderRef.current === socket) loadingOlderRef.current = null;
    if (roomRef.current !== slug || socketRef.current !== socket) return;
    if (!ack.ok) return settle(ack);

    addRoomEvents(eventsFromHistory(ack.history, slug));
    setMessages((existing) => mergeHistory(existing, ack.history, slug));
    setMessageHistory({
      older: typeof ack.older === "number" ? ack.older : 0,
      paged: true,
    });
  }, [addRoomEvents, emitWithAck, settle]);

  // Adds the guest's reaction to a message, or takes it back; the room is told what the reactions are now.
  const react = useCallback(
    async (messageId: string, emoji: string): Promise<boolean> => {
      const ack = await emitWithAck("reaction:toggle", { messageId, emoji });
      settle(ack);
      return ack.ok;
    },
    [emitWithAck, settle],
  );

  const sendAnnouncement = useCallback(
    async (text: string): Promise<AnnounceResult> =>
      toResult(await emitWithAck("announce:send", { text })),
    [emitWithAck],
  );

  // Keep personally reported messages readable; only a server moderation notice hides them.
  const reportMessage = useCallback(
    async (
      messageId: string,
      reason: ReportReason,
      note?: string,
      messageIds?: string[],
      key?: string,
    ): Promise<ActionResult> => {
      const roomSlug = roomRef.current;
      const result = toResult(
        await emitWithAck("message:report", {
          ...(messageIds ? { messageIds, key } : { messageId }),
          reason,
          ...(note ? { note } : {}),
        }),
      );

      if (result.ok) {
        setMessages((previous) =>
          previous.map((message) =>
            (messageIds ?? [messageId]).includes(message.id) &&
            message.roomSlug === roomSlug &&
            !message.banned
              ? {
                  ...message,
                  report: {
                    reason,
                    note: note?.trim() || null,
                    reportedAt: new Date().toISOString(),
                  },
                }
              : message,
          ),
        );
      }

      return result;
    },
    [emitWithAck],
  );

  const dismissAnnouncement = useCallback(() => {
    setAnnouncement((current) => {
      if (current) dismissedAnnouncementRef.current = current.id;
      return null;
    });
  }, []);

  const clearError = useCallback(() => setError(null), []);

  // The admin's way to try a guest blocking them: the same thing the server tells when somebody does.
  const simulateDirectBlock = useCallback(
    (person: Member, blocked: boolean) => receiveDirectBlock(person, blocked),
    [receiveDirectBlock],
  );

  // One of the admin's testing tools (see the chat-server's adminRooms.ts).
  const adminTool = useCallback(
    async (event: string, payload?: unknown): Promise<ActionResult> => {
      const ack = await emitWithAck(event, payload);
      settle(ack);
      return toResult(ack);
    },
    [emitWithAck, settle],
  );

  useEffect(
    () => () => {
      cancelReconnect();
      closeSocket();
    },
    [cancelReconnect, closeSocket],
  );

  // The same array until something changes, so that what depends on it is not run by every render.
  const roomEventsHere = useMemo(
    () => roomEvents.filter((event) => event.roomSlug === roomSlug),
    [roomEvents, roomSlug],
  );

  return {
    status,
    session,
    ownGuestIds,
    guestIds: () => ownGuestIdsRef.current,
    resume: () => resumeRef.current,
    setAuthToken: (token: string) => {
      tokenRef.current = token;
    },
    roomSlug,
    queue,
    members,
    messages,
    roomCheckpoint,
    requestRoomActivity,
    roomEvents: roomEventsHere,
    error,
    retryAfterSeconds,
    announcement,
    announcements,
    idleDeadline,
    typing,
    direct,
    connect,
    joinRoom,
    cancelQueue,
    leaveRoom,
    sendMessage,
    messageHistory,
    loadOlder,
    react,
    reportMessage,
    clearMessageReports: (guestId: string) =>
      setMessages((previous) =>
        previous.map((message) =>
          message.guestId === guestId && message.report
            ? { ...message, report: undefined }
            : message,
        ),
      ),
    sendAnnouncement,
    updateProfile,
    claimAccount: async (input: PasswordClaim) => {
      const ack = await emitWithAck("account:claim", input);
      if (!ack.ok)
        throw new AccountError(
          ack.error === "rate_limited" ? "too_many_attempts" : ack.error,
        );
      return parseAccountSession(ack.account);
    },
    dismissAnnouncement,
    disconnect,
    clearError,
    adminTool,
    simulateDirectBlock,
    crowd,
    adminCounts,
    adminPeople,
  };
}

export type DirectApi = ReturnType<typeof useChat>["direct"];

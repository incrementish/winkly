import crypto from "crypto";
import type { Server as HttpServer } from "http";
import { Server, type Socket } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { z } from "zod";
import {
  PROFILE_UPDATE_EVENT,
  TYPING_EVENT,
  TYPING_TTL_MS,
  type TypingNotice,
} from "../../../shared/chatProtocol.mjs";

import { ageFromBirthDate, parseAge } from "./age.js";
import {
  ADMIN_ROOMS,
  fakeMember,
  isAdminRoom,
  type FakeMember,
} from "./adminRooms.js";
import { createCrowd, crowdReply, MAX_CROWD, type Crowd } from "./crowd.js";
import { parseAvatar, parsePicture, type Avatar } from "./avatars.js";
import { isBanned } from "./bans.js";
import {
  claimAnnouncementSlot,
  getLatestAnnouncement,
  saveAnnouncement,
  type Announcement,
} from "./announcements.js";
import { env } from "./env.js";
import { verifyHuman } from "./turnstile.js";
import {
  clearHistory,
  findQuote,
  getHistory,
  historyPage,
  markAway,
  publicQuote,
  recordMessage,
  recordMovement,
  roomActivitySince,
  redactMessagesFrom,
  reportMessage,
  reportMessages,
  takeAway,
  toggleReaction,
} from "./history.js";
import {
  hashIdentifier,
  getClientIp,
  hashMember,
  memberGuestId,
  moderatorGuestId,
  validateNickname,
} from "./identity.js";
import { MAX_MESSAGE_LENGTH, slidingWindow } from "./limits.js";
import { handleProfileUpdate } from "./socketProfile.js";
import { profilePhotoKey } from "../../../shared/profilePhotos.mjs";
import {
  MEMBER_INTRODUCTION_QUOTA,
  MEMBER_INTRODUCTION_WINDOW_MS,
} from "../../../shared/memberProtocol.mjs";
import { splitMentions } from "../../../shared/mentionResolution.mjs";
import { claimGuestAccount, PasswordAccountError } from "./passwordAccounts.js";
import { withProfileLock } from "./profileLock.js";
import {
  getModerators,
  getModeratorNames,
  isReservedNickname,
} from "./names.js";
import { isReactionEmoji } from "./reactions.js";
import {
  fetchUser,
  hasAcceptedMemberContact,
  hasPersonReport,
  REPORT_REASONS,
  type ReportReason,
} from "./payloadClient.js";
import { recordReport } from "./reports.js";
import {
  reportNoteSchema,
  REPORT_MESSAGE_LIMIT,
} from "../../../shared/reportDetails.mjs";
import { pubClient, subClient } from "./redis.js";
import { ROLE_RULES, type ChatRole } from "./roles.js";
import { isPersistentSessionActive } from "./persistentSessions.js";
import { getCachedPublicRooms } from "./rooms.js";
import {
  newResumeSecret,
  refreshResume,
  rememberResume,
  RESUME_REFRESH_MS,
  verifyResume,
} from "./resume.js";
import { refreshGuestContactTtl } from "./guestContacts.js";
import { verifyToken } from "./tokens.js";
import { log } from "./log.js";
import { memberIdOfTag } from "./members.js";
import {
  forgetRecentVisitor,
  recentRoomVisitors,
  rememberRecentVisitor,
  type RecentVisitor,
} from "./recentRoomVisitors.js";

// The largest packet a client may send; a longer one closes its connection. The default is 1 MB, while the biggest
// thing a client sends is a 500-character message (3 KB even if every character had to be escaped in JSON).
const MAX_PACKET_BYTES = 8 * 1024;
// How often the server pings a client, and how long it waits for the answer before dropping the connection (these
// are Socket.IO's defaults, set here so that a change of library version cannot change them unnoticed).
const PING_INTERVAL_MS = 25_000;
const PING_TIMEOUT_MS = 20_000;
const MAX_ANNOUNCEMENT_LENGTH = 500;
// Why the server removes somebody, which an admin can have shown to themselves to see what it looks like.
const KICK_REASONS = ["inactivity", "banned", "replaced", "invalid_token"];
// A guest who has done nothing is warned this long before they are disconnected for it (when the timeout is longer).
const IDLE_WARNING_BEFORE_MS = 2 * 60_000;
// An intentional departure is not announced if the guest returns within this long. Unexpected transport drops
// have their own longer recovery window.
const LEAVE_GRACE_MS = 15_000;
const DISCONNECT_GRACE_MS = 2 * 60_000;
const RATE_LIMIT_MAX_MESSAGES = 5;
const RATE_LIMIT_WINDOW_MS = 5_000;
// Starting a conversation reaches somebody new, so it is limited more tightly than messages in one already going.
// Members' introductions use the same quota.
const NEW_CONVERSATIONS_PER_WINDOW = MEMBER_INTRODUCTION_QUOTA;
const NEW_CONVERSATION_WINDOW_MS = MEMBER_INTRODUCTION_WINDOW_MS;
// Bounds what one connection can make the server remember.
const MAX_BLOCKED = 100;
const MAX_REMEMBERED_PARTNERS = 200;
const MAX_GUEST_ID_LENGTH = 64;
const MAX_JOINED_ROOMS = 5;
const ROOM_ACTIVITY_LIMIT = 25;
const roomActivityRequest = z.object({
  rooms: z
    .array(
      z.object({
        slug: z.string().min(1).max(100),
        cursor: z
          .string()
          .max(53)
          .regex(/^[a-f0-9-]{36}:\d+$/)
          .refine((value) => Number.isSafeInteger(Number(value.split(":")[1])))
          .nullable(),
      }),
    )
    .max(ROOM_ACTIVITY_LIMIT),
});
// Reactions are cheap, but each one is rewritten into Redis and shown to the whole room.
const REACTIONS_PER_WINDOW = 10;
const REACTION_WINDOW_MS = 5_000;
// A report can hide somebody's message, so one connection cannot file many of them.
const REPORTS_PER_WINDOW = 5;
const REPORT_WINDOW_MS = 60_000;

function disconnectSocket(socket: Socket): void {
  if (socket.conn.transport.name !== "polling") {
    socket.disconnect(true);
    return;
  }

  // Let a polling client close its own transport before forcibly closing an unresponsive connection.
  const connection = socket.conn;
  socket.disconnect();
  const timeout = setTimeout(() => connection.close(true), 1_000);
  timeout.unref();
  connection.once("close", () => clearTimeout(timeout));
}

interface SocketData {
  guestId: string;
  nickname: string;
  role: ChatRole;
  avatar: Avatar;
  // The picture somebody chose ("lorelei:k3j9x2ab"), which the client draws. A moderator has none.
  picture?: string;
  // Only when the guest said how old they are.
  age?: number;
  birthDate?: string;
  // The Payload account behind a signed-in moderator; others have none.
  accountId?: number;
  // A super-admin, who may use the testing tools (see adminRooms.ts).
  admin?: boolean;
  // The account of a member (the `users` collection), whose profile is kept there.
  memberId?: number;
  sessionId?: string;
  // A member's username, which their display name must not be taken for.
  username?: string;
  ipHash: string;
  // What a ban names to reach this connection's messages and reports: the address hash of a guest, the account's hash
  // for a member (so the ban follows the account to any address).
  identityHash: string;
  // Set when a ban removes the guest, so a message still being recorded at that moment is dropped.
  banned?: boolean;
  roomSlug?: string;
  roomSlugs?: string[];
  recentMessageTimes: number[];
  // When the guest last changed their profile, for the limit on that.
  profileChangeTimes: number[];
  // When the guest last reacted to a message, for the limit on that.
  reactionTimes: number[];
  // When the guest last reported a message, for the limit on that.
  reportTimes: number[];
  // Whose direct messages this connection does not want. Arrays, because the data is copied between nodes as JSON.
  blockedGuestIds: string[];
  // Who this connection has messaged, and when it started those conversations, for the new-conversation limit.
  dmPartners: string[];
  dmStartTimes: number[];
  // Who this connection has agreed to hear from, and who it has turned away. Only the one written to decides, so each
  // connection keeps its own answers and is trusted about nobody else's.
  dmAccepted: string[];
  dmDeclined: string[];
  // When this guest last got a message through, for slow mode.
  lastMessageAt?: number;
}

type Ack = (
  response:
    | { ok: true; [key: string]: unknown }
    | { ok: false; error: string; retryAfterMs?: number },
) => void;

const roomKey = (slug: string) => `room:${slug}`;
const guestKey = (guestId: string) => `guest:${guestId}`;

async function publishRecentVisitors(
  io: Server,
  slug: string,
  current: () => boolean = () => true,
): Promise<RecentVisitor[]> {
  const [members, recent] = await Promise.all([
    io.in(roomKey(slug)).fetchSockets(),
    recentRoomVisitors(slug),
  ]);
  const online = new Set(
    members.map((member) => (member.data as SocketData).guestId),
  );
  const visitors = recent.filter((visitor) => !online.has(visitor.guestId));
  if (current())
    io.to(roomKey(slug)).emit("room:recent", { roomSlug: slug, visitors });
  return visitors;
}
const directWatchKey = (guestId: string) => `direct-watch:${guestId}`;

// Every connected admin: the test rooms' people and crowd stay while one is, wherever they are, and each is told how the
// crowd stands and how many are in the rooms.
const ADMIN_KEY = "admins";

// Runs tasks for the same room one at a time so a capacity check and the join that follows can't interleave.
// Only covers this process; multiple nodes would need a Redis-side counter.
const roomLocks = new Map<string, Promise<void>>();

function withRoomLock<T>(slug: string, task: () => Promise<T>): Promise<T> {
  const result = (roomLocks.get(slug) ?? Promise.resolve()).then(task);
  const tail = result.then(
    () => {},
    () => {},
  );

  roomLocks.set(slug, tail);
  void tail.then(() => {
    if (roomLocks.get(slug) === tail) roomLocks.delete(slug);
  });

  return result;
}

function stringField(payload: unknown, field: string): string {
  const value = (payload as Record<string, unknown> | null | undefined)?.[
    field
  ];
  return typeof value === "string" ? value : "";
}

// A message may run over several lines, but a run of blank ones would only make it tall: more than one in a row is
// cut to one.
function messageText(payload: unknown): string {
  return stringField(payload, "text")
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// The ack a client gave, or one that does nothing: a client may emit without waiting for an answer.
function ackOf(ack: unknown): Ack {
  return typeof ack === "function" ? (ack as Ack) : () => {};
}

// Milliseconds until this connection may send another message of any kind; 0 when it may now. Messages in rooms and
// direct messages count together.
function floodWaitMs(data: SocketData, now: number): number {
  const { recent, waitMs } = slidingWindow(
    data.recentMessageTimes,
    now,
    RATE_LIMIT_WINDOW_MS,
    RATE_LIMIT_MAX_MESSAGES,
  );
  data.recentMessageTimes = recent;

  return waitMs;
}

// Milliseconds until this connection may react to another message; 0 when it may now.
function reactionWaitMs(data: SocketData, now: number): number {
  const { recent, waitMs } = slidingWindow(
    data.reactionTimes,
    now,
    REACTION_WINDOW_MS,
    REACTIONS_PER_WINDOW,
  );
  data.reactionTimes = recent;

  return waitMs;
}

// The flood limit, plus the limit on starting conversations when this one is new to the sender.
export function directMessageWaitMs(
  data: SocketData,
  toGuestId: string,
  now: number,
): number {
  const flood = floodWaitMs(data, now);

  if (
    data.dmPartners.includes(toGuestId) ||
    data.dmAccepted.includes(toGuestId)
  )
    return flood;

  const { recent, waitMs } = slidingWindow(
    data.dmStartTimes,
    now,
    NEW_CONVERSATION_WINDOW_MS,
    NEW_CONVERSATIONS_PER_WINDOW,
  );
  data.dmStartTimes = recent;

  return Math.max(flood, waitMs);
}

// The picture, for putting beside the avatar wherever one is sent: nothing when there is none.
const pictureOf = (data: { picture?: string }) =>
  data.picture === undefined ? {} : { picture: data.picture };

export function createSocketServer(
  httpServer: HttpServer,
  options: {
    inactivityTimeoutMs?: number;
    // How long before an inactivity disconnect the guest is warned, once for each.
    idleWarningBeforeMs?: number;
    // How long somebody can be out of a room before the room is told they went.
    leaveGraceMs?: number;
    disconnectGraceMs?: number;
    maxConnectionsPerIp?: number;
    trustedProxyHops?: number;
    // An empty string means no moderator can sign in, like leaving AUTH_TOKEN_SECRET unset.
    authTokenSecret?: string;
    // How long the crowd of a test room takes to come in.
    crowdRampMs?: number;
  } = {},
): Server {
  const authTokenSecret = options.authTokenSecret ?? env.AUTH_TOKEN_SECRET;
  const inactivityTimeoutMs =
    options.inactivityTimeoutMs ?? env.INACTIVITY_TIMEOUT_MS;
  const idleWarningBeforeMs =
    options.idleWarningBeforeMs ?? IDLE_WARNING_BEFORE_MS;
  const leaveGraceMs = options.leaveGraceMs ?? LEAVE_GRACE_MS;
  const disconnectGraceMs =
    options.disconnectGraceMs ?? options.leaveGraceMs ?? DISCONNECT_GRACE_MS;
  // Undefined means no cap.
  const maxConnectionsPerIp =
    options.maxConnectionsPerIp ?? env.MAX_CONNECTIONS_PER_IP;
  const trustedProxyHops = options.trustedProxyHops ?? env.TRUST_PROXY_HOPS;
  // Live connections per hashed IP on this process; with several nodes the cap applies to each separately.
  const connectionsPerIp = new Map<string, number>();
  const claimAttempts = new Map<string, number[]>();
  // The secret each connection was given for resuming its identity. Kept out of the socket's data on purpose: that
  // is copied between nodes, and this belongs to the one client it was sent to.
  const resumeSecrets = new WeakMap<object, string>();
  // The people made up in the test rooms, by room. Only on this node: the test rooms are for one admin at a time.
  const fakeMembers = new Map<string, FakeMember[]>();
  const adminRooms = ADMIN_ROOMS.map((room) => ({
    ...room,
    maxMembers: Number(room.maxMembers),
  }));
  const adminRoomOf = (slug: string) =>
    adminRooms.find((room) => room.slug === slug);
  type QueueEntry = { ahead: number; admit: () => Promise<boolean> };
  const roomQueues = new Map<string, Map<string, QueueEntry>>();

  function notifyQueue(slug: string): void {
    let position = 0;
    for (const [socketId, entry] of roomQueues.get(slug) ?? []) {
      io.to(socketId).emit("room:queue", {
        roomSlug: slug,
        position: ++position + entry.ahead,
      });
    }
  }

  function removeFromQueue(socketId: string): void {
    for (const [slug, queue] of roomQueues) {
      if (!queue.delete(socketId)) continue;
      if (queue.size === 0) roomQueues.delete(slug);
      notifyQueue(slug);
      drainQueue(slug);
    }
  }

  function drainQueue(slug: string): void {
    if (!roomQueues.has(slug)) return;
    void withRoomLock(slug, async () => {
      const queue = roomQueues.get(slug);
      while (queue?.size) {
        const entry = queue.values().next().value;
        if (!entry || !(await entry.admit())) break;
      }
    }).catch((error) => log.error("Failed to admit a queued guest", error));
  }

  const io = new Server(httpServer, {
    cors: { origin: env.WEB_ORIGIN, credentials: true },
    maxHttpBufferSize: MAX_PACKET_BYTES,
    pingInterval: PING_INTERVAL_MS,
    pingTimeout: PING_TIMEOUT_MS,
  });
  const recentTimers = new Map<string, NodeJS.Timeout>();
  const recentRevisions = new Map<string, number>();
  let closed = false;
  const refreshRecentVisitors = async (slug: string): Promise<void> => {
    const revision = (recentRevisions.get(slug) ?? 0) + 1;
    recentRevisions.set(slug, revision);
    const current = () => !closed && recentRevisions.get(slug) === revision;
    clearTimeout(recentTimers.get(slug));
    recentTimers.delete(slug);
    try {
      const visitors = await publishRecentVisitors(io, slug, current);
      if (!current() || !visitors.length) return;
      const expiry = visitors.reduce(
        (earliest, visitor) => Math.min(earliest, visitor.expiresAt),
        Infinity,
      );
      const timer = setTimeout(
        () => void refreshRecentVisitors(slug),
        Math.max(1, expiry - Date.now()),
      );
      timer.unref();
      recentTimers.set(slug, timer);
    } catch (error) {
      log.error("Failed to load recent room visitors", error);
      if (current())
        io.to(roomKey(slug)).emit("room:recent:error", { roomSlug: slug });
    }
  };
  httpServer.once("close", () => {
    closed = true;
    for (const timer of recentTimers.values()) clearTimeout(timer);
    recentTimers.clear();
    recentRevisions.clear();
  });

  io.adapter(
    createAdapter(pubClient, subClient, { key: env.SOCKET_ADAPTER_KEY }),
  );

  const lobby = io.of("/lobby");
  const lobbyConnections = new Map<string, number>();
  lobby.use((socket, next) => {
    const ipHash = hashIdentifier(
      getClientIp(socket.handshake, trustedProxyHops),
    );
    const count = lobbyConnections.get(ipHash) ?? 0;
    if (count >= (maxConnectionsPerIp ?? 10)) {
      return next(new Error("too_many_connections"));
    }
    lobbyConnections.set(ipHash, count + 1);
    socket.data.ipHash = ipHash;
    next();
  });
  lobby.on("connection", (socket) => {
    socket.on("disconnect", () => {
      const count = (lobbyConnections.get(socket.data.ipHash) ?? 1) - 1;
      if (count > 0) lobbyConnections.set(socket.data.ipHash, count);
      else lobbyConnections.delete(socket.data.ipHash);
    });
  });
  let lobbyUpdate: ReturnType<typeof setTimeout> | undefined;
  function notifyLobby(): void {
    if (lobbyUpdate) return;
    lobbyUpdate = setTimeout(() => {
      lobbyUpdate = undefined;
      lobby.emit("rooms:changed", { kind: "presence" });
    }, 150);
    lobbyUpdate.unref();
  }
  httpServer.once("close", () => clearTimeout(lobbyUpdate));

  // People who were only for show go when the last real one does; in a test room, when the last admin does.
  async function dropShow(slug: string): Promise<void> {
    if (
      isAdminRoom(slug) &&
      (await io.in(ADMIN_KEY).fetchSockets()).length > 0
    ) {
      return;
    }

    fakeMembers.delete(slug);
    stopCrowdTyping(slug);
    crowd.discard(slug);
  }

  // Who is in a test room, the people who are not there too: what its card in the list says.
  async function peopleIn(slug: string): Promise<number> {
    const here = (await io.in(roomKey(slug)).fetchSockets()).filter(
      (member) => (member.data as SocketData).role !== "moderator",
    ).length;

    return here + (fakeMembers.get(slug)?.length ?? 0);
  }

  async function mentionedPeople(slug: string, text: string) {
    const sockets = await io.in(roomKey(slug)).fetchSockets();
    const people = [
      ...sockets.map((socket) => directPartner(socket.data as SocketData)),
      ...(fakeMembers.get(slug) ?? []),
    ];
    const mentioned = splitMentions(text, people).flatMap((piece) =>
      typeof piece === "string" ? [] : [piece.mention],
    );
    const names = new Set(
      mentioned.map((person) =>
        person.nickname.normalize("NFKC").toLowerCase(),
      ),
    );
    return [
      ...new Map(
        people
          .filter((person) =>
            names.has(person.nickname.normalize("NFKC").toLowerCase()),
          )
          .map((person) => [person.guestId, person]),
      ).values(),
    ];
  }

  async function emitPresence(slug: string): Promise<void> {
    const members = await io.in(roomKey(slug)).fetchSockets();
    if (!isAdminRoom(slug)) notifyLobby();

    for (const member of members) {
      const data = member.data as SocketData;
      io.to(directWatchKey(data.guestId)).emit("dm:presence", {
        guestIds: [data.guestId],
        members: [directPartner(data)],
      });
    }

    if (members.length === 0) await dropShow(slug);

    io.to(roomKey(slug)).emit("room:presence", {
      roomSlug: slug,
      members: [
        ...members.map((member) => {
          const data = member.data as SocketData;
          const age = data.birthDate
            ? ageFromBirthDate(data.birthDate)
            : data.age;
          return {
            guestId: (member.data as SocketData).guestId,
            nickname: (member.data as SocketData).nickname,
            role: (member.data as SocketData).role,
            avatar: (member.data as SocketData).avatar,
            ...pictureOf(member.data as SocketData),
            ...(age === undefined ? {} : { age }),
          };
        }),
        ...(fakeMembers.get(slug) ?? []),
      ],
    });
    void refreshRecentVisitors(slug);

    if (isAdminRoom(slug)) {
      io.to(ADMIN_KEY).emit("admin:people", {
        roomSlug: slug,
        members: fakeMembers.get(slug) ?? [],
      });
      io.to(ADMIN_KEY).emit("admin:count", {
        roomSlug: slug,
        count: await peopleIn(slug),
      });
    }
    drainQueue(slug);
  }

  const announceFake = (
    slug: string,
    event: "joined" | "left",
    who: FakeMember,
  ) =>
    io.to(roomKey(slug)).emit("room:event", {
      id: crypto.randomUUID(),
      roomSlug: slug,
      sentAt: new Date().toISOString(),
      event,
      guestId: who.guestId,
      nickname: who.nickname,
    });

  // How many more people a test room has room for; unlimited when it has no limit.
  async function seatsLeft(slug: string): Promise<number> {
    const limit = adminRoomOf(slug)?.maxMembers;

    if (typeof limit !== "number") return Infinity;

    return Math.max(0, limit - (await peopleIn(slug)));
  }

  const crowdTyping = new Map<
    string,
    {
      owner: string;
      notices: TypingNotice[];
      refresh: NodeJS.Timeout;
      end: NodeJS.Timeout;
    }
  >();

  function emitCrowdTyping(notice: TypingNotice) {
    io.to(
      notice.toGuestId ? guestKey(notice.toGuestId) : roomKey(notice.roomSlug!),
    ).emit(TYPING_EVENT, notice);
  }

  function stopCrowdTyping(slug: string) {
    const preview = crowdTyping.get(slug);
    if (!preview) return;
    clearInterval(preview.refresh);
    clearTimeout(preview.end);
    crowdTyping.delete(slug);
    for (const notice of preview.notices)
      emitCrowdTyping({ ...notice, active: false });
  }

  // The crowd of a test room: made-up people who write and react as real ones would, through the same paths.
  const crowd: Crowd = createCrowd(
    {
      fakes: fakeMembers,
      seatsLeft,
      typing: (slug, who, active) => {
        if (
          crowdTyping
            .get(slug)
            ?.notices.some((notice) => notice.guestId === who.guestId)
        )
          return;
        io.to(roomKey(slug)).emit(TYPING_EVENT, {
          guestId: who.guestId,
          nickname: who.nickname,
          active,
          roomSlug: slug,
        });
      },
      say: async (slug, who, text) => {
        let mentions;
        try {
          mentions = text.includes("@")
            ? await mentionedPeople(slug, text)
            : undefined;
        } catch (error) {
          log.error("Failed to resolve crowd message mentions", error);
          return;
        }
        const message = {
          id: crypto.randomUUID(),
          roomSlug: slug,
          guestId: who.guestId,
          nickname: who.nickname,
          role: who.role,
          avatar: who.avatar,
          picture: who.picture,
          text,
          ...(mentions ? { mentions } : {}),
          sentAt: new Date().toISOString(),
        };

        const activityCursor = await recordMessage({
          ...message,
          ipHash: "",
        }).catch((error) =>
          log.error("Failed to record a message of the crowd", error),
        );
        io.to(roomKey(slug)).emit("message:new", {
          ...message,
          ...(activityCursor ? { activityCursor } : {}),
        });
        crowd.heard(slug, message);
      },
      react: async (slug, who, messageId, emoji) => {
        try {
          const result = await toggleReaction(slug, messageId, emoji, {
            guestId: who.guestId,
            nickname: who.nickname,
          });

          if (result.ok) {
            io.to(roomKey(slug)).emit("reaction:update", {
              roomSlug: slug,
              messageId,
              reactions: result.reactions,
            });
          }
        } catch (error) {
          log.error("Failed to record a reaction of the crowd", error);
        }
      },
      joined: async (slug, who) => {
        announceFake(slug, "joined", who);
        await emitPresence(slug);
      },
      withRoomLock,
      left: async (slug, who) => {
        if (
          crowdTyping
            .get(slug)
            ?.notices.some((notice) => notice.guestId === who.guestId)
        )
          stopCrowdTyping(slug);
        announceFake(slug, "left", who);
        await emitPresence(slug);
      },
      changed: (slug, state) =>
        io
          .to(roomKey(slug))
          .to(ADMIN_KEY)
          .emit("crowd:state", { roomSlug: slug, ...state }),
    },
    { rampMs: options.crowdRampMs },
  );

  // Tells the room that somebody came or went, after it is remembered, so whatever a guest has seen live is also in the
  // history a later joiner reads. Failing to remember it costs the history entry, not the announcement.
  async function announce(
    slug: string,
    event: "joined" | "left",
    data: SocketData,
  ): Promise<void> {
    const movement = {
      id: crypto.randomUUID(),
      roomSlug: slug,
      sentAt: new Date().toISOString(),
      event,
      guestId: data.guestId,
      nickname: data.nickname,
    };

    await recordMovement({ ...movement, ipHash: data.identityHash }).catch(
      (error) => log.error("Failed to remember who came or went", error),
    );
    io.to(roomKey(slug)).emit("room:event", movement);
  }

  // Not announced when the guest is back from a moment ago: whoever left is still in the room as far as anybody knows.
  async function announceJoin(slug: string, data: SocketData): Promise<void> {
    if (data.banned) return;

    const returned = await takeAway(slug, data.guestId).catch((error) => {
      log.error("Failed to read who was away", error);
      return false;
    });

    if (!returned) await announce(slug, "joined", data);
  }

  // Announced once the guest has stayed away for the grace period; whichever of that and their return comes first
  // takes the mark, so only one of them says anything.
  function announceLeave(
    slug: string,
    data: SocketData,
    graceMs = leaveGraceMs,
  ): void {
    if (data.banned) return;
    const who = { ...data };
    const marker = crypto.randomUUID();

    const settle = async () => {
      if (graceMs > 0 && !(await takeAway(slug, who.guestId, marker))) return;
      await announce(slug, "left", who);
    };
    const failed = (error: unknown) =>
      log.error("Failed to announce that somebody left", error);

    if (graceMs <= 0) {
      settle().catch(failed);
      return;
    }

    markAway(slug, who.guestId, graceMs * 2, marker)
      .then(() => {
        setTimeout(() => settle().catch(failed), graceMs).unref();
      })
      .catch(failed);
  }

  async function findGuest(guestId: string) {
    return (await io.in(guestKey(guestId)).fetchSockets()).find(
      (member) => (member.data as SocketData).guestId === guestId,
    );
  }

  function directPartner(data: SocketData) {
    return {
      guestId: data.guestId,
      nickname: data.nickname,
      role: data.role,
      avatar: data.avatar,
      ...(data.age === undefined ? {} : { age: data.age }),
      ...pictureOf(data),
    };
  }

  async function emitDirectPresence(guestId: string) {
    const member = await findGuest(guestId);
    io.to(directWatchKey(guestId)).emit("dm:presence", {
      guestIds: [guestId],
      members: member ? [directPartner(member.data as SocketData)] : [],
    });
  }

  // Sign-in, reserved-name and ban checks run before the connection is accepted; they fail closed when a cache is
  // unreachable. A moderator arrives with a signed token and gets the name from their account; a guest picks a
  // nickname, which must not look like a moderator's.
  io.use(async (socket, next) => {
    const auth = socket.handshake.auth ?? {};
    let nickname: string | null;
    let role: ChatRole = "guest";
    let accountId: number | undefined;
    let sessionId: string | undefined;
    let admin = false;
    let memberId: number | undefined;
    let username: string | undefined;
    let avatar: Avatar = "other";
    let picture: string | undefined;
    let age: number | undefined;
    let birthDate: string | undefined;

    if (auth.token !== undefined) {
      const claims = authTokenSecret
        ? verifyToken(auth.token, { secret: authTokenSecret })
        : undefined;

      if (!claims) return next(new Error("invalid_token"));

      if (claims.sessionId) {
        try {
          if (!(await isPersistentSessionActive(claims.sessionId, claims)))
            return next(new Error("invalid_token"));
          sessionId = claims.sessionId;
        } catch (error) {
          log.error("Persistent session check failed", error);
          return next(new Error("unavailable"));
        }
      }

      if (claims.role === "member") {
        // The token proves whose account it is; who they are shown as is what the account says now.
        try {
          const user = await fetchUser(claims.sub);

          if (!user) return next(new Error("invalid_token"));

          nickname = user.displayName;
          username = user.nickname;
          avatar = user.avatar;
          picture = user.picture;
          age = user.age;
          birthDate = user.birthDate;
          memberId = user.id;
          role = "member";
        } catch (error) {
          log.error("Account check failed", error);
          return next(new Error("unavailable"));
        }
      } else {
        // The token proves who signed in, not that they still may moderate: the account could have been removed since.
        try {
          const moderators = await getModerators();

          if (!moderators) {
            log.error("Moderators have not been read from Payload yet");
            return next(new Error("unavailable"));
          }

          if (!moderators.some((moderator) => moderator.id === claims.sub)) {
            return next(new Error("invalid_token"));
          }

          const moderator = moderators.find(
            (person) => person.id === claims.sub,
          )!;
          admin = moderator.admin === true;
          nickname = moderator.name ?? claims.name;
          avatar = moderator.avatar ?? "other";
          picture = moderator.picture;
          birthDate = moderator.birthDate;
          age = birthDate ? ageFromBirthDate(birthDate) : undefined;
        } catch (error) {
          log.error("Moderator check failed", error);
          return next(new Error("unavailable"));
        }

        role = claims.role;
        accountId = claims.sub;
      }
    } else {
      nickname = validateNickname(auth.nickname);

      if (!nickname) {
        return next(new Error("invalid_nickname"));
      }

      try {
        if (isReservedNickname(nickname, await getModeratorNames())) {
          return next(new Error("reserved_nickname"));
        }
      } catch (error) {
        log.error("Reserved names unavailable", error);
        return next(new Error("unavailable"));
      }

      avatar = parseAvatar(auth.avatar);
      picture = parsePicture(auth.picture);
      if (profilePhotoKey(picture)) return next(new Error("invalid_profile"));
      if (auth.birthDate !== undefined) {
        age = ageFromBirthDate(auth.birthDate);
        if (age === undefined) return next(new Error("invalid_profile"));
        birthDate = auth.birthDate;
      } else age = parseAge(auth.age);
    }

    const ipHash = hashIdentifier(
      getClientIp(socket.handshake, trustedProxyHops),
    );
    const identityHash = memberId === undefined ? ipHash : hashMember(memberId);

    try {
      if (
        !ROLE_RULES[role].ignoresIpBans &&
        ((await isBanned(ipHash)) ||
          (memberId !== undefined && (await isBanned(identityHash))))
      ) {
        return next(new Error("banned"));
      }
    } catch (error) {
      log.error("Ban check failed", error);
      return next(new Error("unavailable"));
    }

    // A reload is a new connection. With the secret the old one was given, the new one is the same guest: it takes
    // the old guest id, so what is addressed to that id (private conversations) carries on. Without it, or when it is
    // not right, the connection simply gets an identity of its own.
    let guestId: string = crypto.randomUUID();
    const claimedId = typeof auth.guestId === "string" ? auth.guestId : "";
    const claimedSecret =
      typeof auth.resumeSecret === "string" ? auth.resumeSecret : "";

    try {
      // An account always has the same guest id and its token proves it, so no secret is needed to take over; a guest
      // needs the one the old connection was given.
      const takenOver =
        accountId !== undefined
          ? moderatorGuestId(accountId)
          : memberId !== undefined
            ? memberGuestId(memberId)
            : claimedId &&
                claimedSecret &&
                (await verifyResume(claimedId, claimedSecret))
              ? claimedId
              : undefined;

      if (role === "guest" && !takenOver) {
        const humanError = await verifyHuman(
          auth.humanToken,
          "guest_join",
          getClientIp(socket.handshake, trustedProxyHops),
        );
        if (humanError) return next(new Error(humanError));
      }

      if (takenOver) {
        // The old connection may not have been noticed gone yet; the guest is only in the room once.
        for (const old of await io.fetchSockets()) {
          if ((old.data as SocketData).guestId === takenOver) {
            old.emit("kicked", { reason: "replaced" });
            const local = io.sockets.sockets.get(old.id);
            if (local) disconnectSocket(local);
            else old.disconnect(true);
          }
        }

        guestId = takenOver;
      }

      // A new secret every time: one that was used is no use to anybody who saw it.
      const secret = newResumeSecret();
      await rememberResume(guestId, secret);
      resumeSecrets.set(socket, secret);
    } catch (error) {
      log.error("Resuming an identity failed", error);
      return next(new Error("unavailable"));
    }

    // Everything from here to next() is synchronous. The guest may have left during the checks above; if so
    // Socket.IO never emits "connection", so a slot reserved now would never be released.
    if (socket.client.conn.readyState !== "open") {
      return next(new Error("closed"));
    }

    if (
      maxConnectionsPerIp !== undefined &&
      !ROLE_RULES[role].ignoresConnectionCap
    ) {
      const current = connectionsPerIp.get(ipHash) ?? 0;

      if (current >= maxConnectionsPerIp) {
        return next(new Error("too_many_connections"));
      }

      connectionsPerIp.set(ipHash, current + 1);
    }

    socket.data = {
      guestId,
      nickname,
      role,
      avatar,
      picture,
      age,
      birthDate,
      accountId,
      ...(admin ? { admin } : {}),
      memberId,
      sessionId,
      username,
      ipHash,
      identityHash,
      ...(auth.multiRoom === true ? { roomSlugs: [] } : {}),
      recentMessageTimes: [],
      profileChangeTimes: [],
      reactionTimes: [],
      reportTimes: [],
      blockedGuestIds: [],
      dmPartners: [],
      dmStartTimes: [],
      dmAccepted: [],
      dmDeclined: [],
    } satisfies SocketData;
    next();
  });

  io.on("connection", async (socket) => {
    const data = socket.data as SocketData;
    if (data.sessionId) {
      try {
        const sub = data.memberId ?? data.accountId;
        if (
          sub === undefined ||
          data.role === "guest" ||
          !(await isPersistentSessionActive(data.sessionId, {
            sub,
            role: data.role,
          }))
        ) {
          socket.emit("kicked", { reason: "invalid_token" });
          disconnectSocket(socket);
          return;
        }
        if (!socket.connected) return;
      } catch (error) {
        log.error("Persistent session connection check failed", error);
        socket.emit("kicked", { reason: "unavailable" });
        disconnectSocket(socket);
        return;
      }
    }
    const resumeSecret = resumeSecrets.get(socket);
    if (resumeSecret) {
      const resumeRefresh = setInterval(() => {
        void refreshResume(data.guestId, resumeSecret)
          .then(async (refreshed) => {
            if (!refreshed && socket.connected) {
              socket.emit("kicked", { reason: "invalid_token" });
              disconnectSocket(socket);
            }
            if (refreshed) await refreshGuestContactTtl(data.guestId);
          })
          .catch((error) => log.error("Failed to refresh chat session", error));
      }, RESUME_REFRESH_MS);
      resumeRefresh.unref();
      socket.once("disconnect", () => clearInterval(resumeRefresh));
    }
    const reportBlockError = async (target: string) => {
      if (target.startsWith("fake-")) return undefined;
      try {
        if (await hasPersonReport(data.guestId, target))
          return "person_report_active";
        if (await hasPersonReport(target, data.guestId))
          return "blocked_by_recipient";
      } catch (error) {
        log.error(
          "Failed to check person reports for direct interaction",
          error,
        );
        return "unavailable";
      }
      return undefined;
    };
    void Promise.resolve(socket.join(guestKey(data.guestId)))
      .then(() => emitDirectPresence(data.guestId))
      .catch((error) => {
        log.error("Failed to register direct message delivery", error);
        disconnectSocket(socket);
      });
    let watchedDirectIds: string[] = [];
    let directWatchVersion = 0;
    let directWatchReady = false;
    let directWatchTimes: number[] = [];
    let roomActivityTimes: number[] = [];
    let claiming = false;
    let claimed = false;
    let queueTest = { enabled: false, ahead: 0 };
    // An admin in a test room is treated like anybody else, unless they choose to be a moderator there.
    let actAsModerator = false;
    const moderating = (slug = data.roomSlug) =>
      data.role === "moderator" &&
      (!data.admin || actAsModerator || !isAdminRoom(slug ?? ""));

    const joinedRooms = () =>
      data.roomSlugs ?? (data.roomSlug ? [data.roomSlug] : []);
    const roomJoinedAt = new Map<string, number>();

    // First, so the slot reserved in the middleware is always given back.
    socket.on("disconnect", () => {
      if (
        maxConnectionsPerIp === undefined ||
        ROLE_RULES[data.role].ignoresConnectionCap
      ) {
        return;
      }

      const remaining = (connectionsPerIp.get(data.ipHash) ?? 1) - 1;
      if (remaining > 0) connectionsPerIp.set(data.ipHash, remaining);
      else connectionsPerIp.delete(data.ipHash);
    });

    for (const previous of io.of("/").sockets.values()) {
      if (
        previous.id !== socket.id &&
        (previous.data as SocketData).guestId === data.guestId
      ) {
        previous.emit("kicked", { reason: "replaced" });
        disconnectSocket(previous);
      }
    }

    let typing: TypingNotice | null = null;
    const fakeReplies = new Map<
      string,
      { notice: TypingNotice; timer: NodeJS.Timeout }
    >();

    function stopFakeReplies() {
      for (const { notice, timer } of fakeReplies.values()) {
        clearTimeout(timer);
        socket.emit(TYPING_EVENT, { ...notice, active: false });
      }
      fakeReplies.clear();
    }
    let typingTimer: ReturnType<typeof setTimeout> | undefined;
    let typingVersion = 0;
    let typingTimes: number[] = [];

    function publishTyping(notice: TypingNotice) {
      socket
        .to(
          notice.toGuestId
            ? guestKey(notice.toGuestId)
            : roomKey(notice.roomSlug!),
        )
        .emit(TYPING_EVENT, notice);
    }

    function stopTyping() {
      typingVersion += 1;
      clearTimeout(typingTimer);
      if (typing) publishTyping({ ...typing, active: false });
      typing = null;
    }

    async function rememberDeparture(slug: string): Promise<boolean> {
      const joinedAt = roomJoinedAt.get(slug);
      roomJoinedAt.delete(slug);
      if (
        data.banned ||
        joinedAt === undefined ||
        Date.now() - joinedAt < 30_000
      )
        return false;
      try {
        await rememberRecentVisitor(slug, {
          guestId: data.guestId,
          nickname: data.nickname,
          role: data.role,
          avatar: data.avatar,
          ...pictureOf(data),
          ...(data.age === undefined ? {} : { age: data.age }),
          ipHash: data.ipHash,
          identityHash: data.identityHash,
        });
        return true;
      } catch (error) {
        log.error("Failed to remember a recent room visitor", error);
        io.to(roomKey(slug)).emit("room:recent:error", { roomSlug: slug });
        return false;
      }
    }

    async function leaveRoom(slug = data.roomSlug): Promise<void> {
      if (!slug) {
        stopTyping();
        stopFakeReplies();
        return;
      }
      if (!joinedRooms().includes(slug)) return;
      if (slug === data.roomSlug) {
        stopTyping();
        stopFakeReplies();
      }
      if (crowdTyping.get(slug)?.owner === socket.id) stopCrowdTyping(slug);
      if (data.roomSlugs) {
        data.roomSlugs = data.roomSlugs.filter((room) => room !== slug);
        if (data.roomSlug === slug) data.roomSlug = data.roomSlugs.at(-1);
      } else {
        data.roomSlug = undefined;
      }
      await socket.leave(roomKey(slug));
      const remembering = rememberDeparture(slug);
      void remembering.then((remembered) => {
        if (remembered) return refreshRecentVisitors(slug);
      });
      announceLeave(slug, data);
      await emitPresence(slug);
    }

    async function leaveAllRooms(): Promise<void> {
      for (const slug of [...joinedRooms()]) await leaveRoom(slug);
    }

    if (data.admin) {
      void Promise.resolve(socket.join(ADMIN_KEY)).then(async () => {
        for (const { slug } of ADMIN_ROOMS) {
          socket.emit("admin:people", {
            roomSlug: slug,
            members: fakeMembers.get(slug) ?? [],
          });
          socket.emit("crowd:state", { roomSlug: slug, ...crowd.state(slug) });
          socket.emit("admin:count", {
            roomSlug: slug,
            count: await peopleIn(slug),
          });
        }
      });
    }

    socket.emit("session", {
      guestId: data.guestId,
      nickname: data.nickname,
      role: data.role,
      avatar: data.avatar,
      ...pictureOf(data),
      ...(data.age === undefined ? {} : { age: data.age }),
      ...(data.birthDate === undefined ? {} : { birthDate: data.birthDate }),
      ...(data.admin ? { admin: true, adminRooms, queueTest } : {}),
      resumeSecret: resumeSecrets.get(socket),
    });

    // Whoever connects sees the latest announcement, even one made before they arrived. Failing to read it must
    // not stop anyone from chatting.
    getLatestAnnouncement()
      .then((latest) => {
        if (latest) socket.emit("announcement:new", latest);
      })
      .catch((error) => log.error("Failed to read the announcement", error));

    // Background watches and restored direct-message state do not indicate user activity.
    let idleTimers: NodeJS.Timeout[] = [];
    let warned = false;
    const isQueued = () =>
      [...roomQueues.values()].some((queue) => queue.has(socket.id));
    const resetIdleTimer = (): void => {
      idleTimers.forEach(clearTimeout);

      if (warned) {
        warned = false;
        socket.emit("idle:cleared");
      }

      idleTimers = [
        ...(idleWarningBeforeMs < inactivityTimeoutMs
          ? [
              setTimeout(() => {
                if (!data.roomSlug || isQueued()) return;
                warned = true;
                socket.emit("idle:warning", {
                  remainingMs: idleWarningBeforeMs,
                });
              }, inactivityTimeoutMs - idleWarningBeforeMs),
            ]
          : []),
        setTimeout(async () => {
          if (isQueued()) return resetIdleTimer();
          if (!data.roomSlug) return;
          await leaveAllRooms();
          socket.emit("kicked", { reason: "inactivity", roomOnly: true });
        }, inactivityTimeoutMs),
      ];
    };

    resetIdleTimer();
    socket.onAny((event) => {
      if (
        event !== "dm:watch" &&
        event !== "dm:restore" &&
        event !== "room:activity"
      )
        resetIdleTimer();
    });
    socket.on("user:activity", () => {});

    socket.on("room:activity", async (payload: unknown, ack?: Ack) => {
      const reply = ackOf(ack);
      const parsed = roomActivityRequest.safeParse(payload);
      if (
        !parsed.success ||
        new Set(parsed.data.rooms.map((room) => room.slug)).size !==
          parsed.data.rooms.length
      )
        return reply({ ok: false, error: "invalid_request" });

      const now = Date.now();
      const limit = slidingWindow(roomActivityTimes, now, 60_000, 40);
      roomActivityTimes = limit.recent;
      if (limit.waitMs > 0)
        return reply({
          ok: false,
          error: "rate_limited",
          retryAfterMs: limit.waitMs,
        });
      roomActivityTimes.push(now);

      try {
        const publicRooms = await getCachedPublicRooms();
        if (
          parsed.data.rooms.some(
            ({ slug }) =>
              !publicRooms.some((room) => room.slug === slug) &&
              !(data.admin && isAdminRoom(slug)),
          )
        )
          return reply({ ok: false, error: "room_not_found" });
        const excluded = [data.guestId, ...data.blockedGuestIds];
        const rooms = await Promise.all(
          parsed.data.rooms.map(async ({ slug, cursor }) => ({
            slug,
            ...(await roomActivitySince(slug, cursor, excluded, data.guestId)),
          })),
        );
        reply({ ok: true, rooms });
      } catch (error) {
        log.error("Failed to load room activity", error);
        reply({ ok: false, error: "unavailable" });
      }
    });

    socket.on("announce:send", async (payload: unknown, ack?: Ack) => {
      const reply = ackOf(ack);

      if (!ROLE_RULES[data.role].canAnnounce || data.accountId === undefined) {
        return reply({ ok: false, error: "forbidden" });
      }

      const text = stringField(payload, "text").trim();

      // Checked before the wait is taken, so a refused attempt does not use up the moderator's turn.
      if (!text || text.length > MAX_ANNOUNCEMENT_LENGTH) {
        return reply({ ok: false, error: "invalid_message" });
      }

      const announcement: Announcement = {
        id: crypto.randomUUID(),
        text,
        sentAt: new Date().toISOString(),
        name: data.nickname,
      };

      try {
        const waitMs = await claimAnnouncementSlot(data.accountId);

        if (waitMs > 0) {
          return reply({
            ok: false,
            error: "rate_limited",
            retryAfterMs: waitMs,
          });
        }
      } catch (error) {
        log.error("Failed to check the announcement wait", error);
        return reply({ ok: false, error: "unavailable" });
      }

      // Delivered live even if it cannot be kept; only people who connect later would miss it.
      await saveAnnouncement(announcement).catch((error) =>
        log.error("Failed to keep the announcement", error),
      );

      io.emit("announcement:new", announcement);
      reply({ ok: true });
    });

    socket.on(TYPING_EVENT, async (payload: unknown, ack?: Ack) => {
      const reply = ackOf(ack);
      const request = payload as {
        active?: unknown;
        toGuestId?: unknown;
      } | null;
      if (typeof request?.active !== "boolean")
        return reply({ ok: false, error: "invalid_typing" });
      if (!request.active) {
        stopTyping();
        return reply({ ok: true });
      }
      const toGuestId = request.toGuestId;
      if (
        toGuestId !== undefined &&
        (typeof toGuestId !== "string" ||
          !toGuestId ||
          toGuestId.length > MAX_GUEST_ID_LENGTH ||
          toGuestId === data.guestId)
      )
        return reply({ ok: false, error: "invalid_recipient" });
      if (!toGuestId && !data.roomSlug)
        return reply({ ok: false, error: "not_in_room" });
      const now = Date.now();
      const limit = slidingWindow(typingTimes, now, 5000, 8);
      typingTimes = limit.recent;
      if (limit.waitMs > 0) return reply({ ok: false, error: "rate_limited" });
      typingTimes.push(now);
      const version = ++typingVersion;
      const roomSlug = data.roomSlug;
      if (toGuestId) {
        if (data.blockedGuestIds.includes(toGuestId))
          return reply({ ok: false, error: "recipient_blocked" });
        const reportError = await reportBlockError(toGuestId);
        if (reportError) return reply({ ok: false, error: reportError });
        try {
          if (data.memberId !== undefined && toGuestId.startsWith("m-")) {
            const target = await memberIdOfTag(toGuestId);
            if (
              !target ||
              !(await hasAcceptedMemberContact(data.memberId, target))
            )
              return reply({ ok: false, error: "member_contact_unavailable" });
          }
          const recipient = await findGuest(toGuestId);
          if (!recipient) return reply({ ok: false, error: "user_not_found" });
          if (
            ROLE_RULES[data.role].blockable &&
            (recipient.data as SocketData).blockedGuestIds.includes(
              data.guestId,
            )
          )
            return reply({ ok: false, error: "blocked_by_recipient" });
        } catch (error) {
          log.error("Failed to look up typing recipient", error);
          return reply({ ok: false, error: "unavailable" });
        }
      }
      if (
        version !== typingVersion ||
        !socket.connected ||
        data.banned ||
        roomSlug !== data.roomSlug
      )
        return reply({ ok: false, error: "unavailable" });
      if (
        typing &&
        (typing.toGuestId !== toGuestId ||
          typing.roomSlug !== (toGuestId ? undefined : roomSlug))
      )
        stopTyping();
      clearTimeout(typingTimer);
      typing = {
        guestId: data.guestId,
        nickname: data.nickname,
        active: true,
        ...(toGuestId ? { toGuestId } : { roomSlug }),
      };
      publishTyping(typing);
      typingTimer = setTimeout(stopTyping, TYPING_TTL_MS);
      reply({ ok: true });
    });

    socket.on("dm:watch", async (payload: unknown, ack?: Ack) => {
      const reply = ackOf(ack);
      const guestIds = (payload as { guestIds?: unknown } | null)?.guestIds;
      if (
        !Array.isArray(guestIds) ||
        guestIds.length > 50 ||
        guestIds.some(
          (id) =>
            typeof id !== "string" || !id || id.length > MAX_GUEST_ID_LENGTH,
        )
      )
        return reply({ ok: false, error: "invalid_recipient" });

      const next = [...new Set(guestIds as string[])].sort();
      if (
        directWatchReady &&
        JSON.stringify(next) === JSON.stringify(watchedDirectIds)
      ) {
        return reply({ ok: true });
      }
      const now = Date.now();
      const limit = slidingWindow(directWatchTimes, now, 5_000, 20);
      directWatchTimes = limit.recent;
      if (limit.waitMs > 0)
        return reply({
          ok: false,
          error: "rate_limited",
          retryAfterMs: limit.waitMs,
        });
      directWatchTimes.push(now);
      const version = ++directWatchVersion;
      directWatchReady = false;
      const previous = watchedDirectIds;
      watchedDirectIds = next;
      try {
        await Promise.all(
          previous
            .filter((id) => !next.includes(id))
            .map((id) => socket.leave(directWatchKey(id))),
        );
        if (next.length) await socket.join(next.map(directWatchKey));
        const members = next.length
          ? await io.in(next.map(guestKey)).fetchSockets()
          : [];
        if (version !== directWatchVersion) return reply({ ok: true });
        const fake = data.roomSlug
          ? (fakeMembers.get(data.roomSlug) ?? [])
          : [];
        socket.emit("dm:presence", {
          guestIds: next,
          members: [
            ...members.map((member) =>
              directPartner(member.data as SocketData),
            ),
            ...fake.filter((member) => next.includes(member.guestId)),
          ],
        });
        directWatchReady = true;
        reply({ ok: true });
      } catch (error) {
        log.error("Failed to watch direct message partners", error);
        reply({ ok: false, error: "unavailable" });
      } finally {
        for (const room of socket.rooms) {
          if (
            room.startsWith("direct-watch:") &&
            !watchedDirectIds.some((id) => room === directWatchKey(id))
          ) {
            await socket.leave(room);
          }
        }
      }
    });

    // Direct messages go to one connected guest and are never stored. Whoever sent one is shown it too, so
    // a client has one place to read them from.
    socket.on("dm:send", async (payload: unknown, ack?: Ack) => {
      const reply = ackOf(ack);
      const slug = data.roomSlug;

      const toGuestId = stringField(payload, "toGuestId");

      if (!toGuestId || toGuestId === data.guestId) {
        return reply({ ok: false, error: "invalid_recipient" });
      }
      if (data.role === "member" && toGuestId.startsWith("m-")) {
        return reply({ ok: false, error: "member_inbox_required" });
      }

      const text = messageText(payload);

      if (!text || text.length > MAX_MESSAGE_LENGTH) {
        return reply({ ok: false, error: "invalid_message" });
      }

      // Somebody the guest has blocked is not written to until they are unblocked.
      if (data.blockedGuestIds.includes(toGuestId)) {
        return reply({ ok: false, error: "recipient_blocked" });
      }
      const reportError = await reportBlockError(toGuestId);
      if (reportError) return reply({ ok: false, error: reportError });

      const refuse = (waitMs: number) =>
        reply({ ok: false, error: "rate_limited", retryAfterMs: waitMs });
      const firstWait = directMessageWaitMs(data, toGuestId, Date.now());

      if (firstWait > 0) return refuse(firstWait);

      // Somebody who is not there (see adminRooms.ts) has no connection to look up or to send to.
      const fake = (slug ? (fakeMembers.get(slug) ?? []) : []).find(
        (who) => who.guestId === toGuestId,
      );
      let recipient;

      if (!fake) {
        try {
          recipient = await findGuest(toGuestId);
        } catch (error) {
          log.error("Failed to look up the recipient", error);
          return reply({ ok: false, error: "unavailable" });
        }

        if (!recipient) return reply({ ok: false, error: "user_not_found" });
      }

      if (fake && data.roomSlug !== slug)
        return reply({ ok: false, error: "not_in_room" });

      if (!socket.connected || data.banned)
        return reply({ ok: false, error: "unavailable" });

      const recipientData = fake ?? (recipient?.data as SocketData);

      // Somebody who has been blocked is told so, and nothing is sent or counted.
      if (
        recipient &&
        ROLE_RULES[data.role].blockable &&
        (recipientData as SocketData).blockedGuestIds.includes(data.guestId)
      ) {
        return reply({ ok: false, error: "blocked_by_recipient" });
      }

      // Somebody new is written to once, as an introduction, and again only after they accept; a moderator may
      // write to anyone. A guest who is not there (a test room's) answers in the test controls, so only the first
      // message to one is an introduction.
      const peer = recipient ? (recipientData as SocketData) : undefined;
      const agreed =
        moderating() ||
        recipientData.role === "moderator" ||
        data.dmAccepted.includes(toGuestId) ||
        !!peer?.dmAccepted.includes(data.guestId);
      const introduction =
        !agreed && (!!peer || !data.dmPartners.includes(toGuestId));

      if (
        peer &&
        !agreed &&
        (peer.dmDeclined.includes(data.guestId) ||
          peer.dmPartners.includes(data.guestId) ||
          data.dmPartners.includes(toGuestId))
      ) {
        return reply({ ok: false, error: "member_contact_unavailable" });
      }

      // The lookup took time, so the limits are checked again; everything after this is synchronous, so two messages
      // sent back to back cannot both pass.
      const now = Date.now();
      const wait = directMessageWaitMs(data, toGuestId, now);

      if (wait > 0) return refuse(wait);

      data.recentMessageTimes.push(now);

      if (!data.dmPartners.includes(toGuestId)) {
        if (introduction) data.dmStartTimes.push(now);
        data.dmPartners = [...data.dmPartners, toGuestId].slice(
          -MAX_REMEMBERED_PARTNERS,
        );
      }

      const message = {
        id: crypto.randomUUID(),
        fromGuestId: data.guestId,
        fromNickname: data.nickname,
        fromRole: data.role,
        fromAvatar: data.avatar,
        ...(data.picture === undefined ? {} : { fromPicture: data.picture }),
        toGuestId,
        toNickname: recipientData.nickname,
        toAvatar: recipientData.avatar,
        ...(recipientData.picture === undefined
          ? {}
          : { toPicture: recipientData.picture }),
        text,
        sentAt: new Date(now).toISOString(),
        ...(introduction ? { introduction: true } : {}),
      };

      recipient?.emit("dm:new", message);
      socket.emit("dm:new", message);
      reply({ ok: true });

      if (fake && slug && !introduction) answerAsFake(slug, fake);
    });

    // Somebody who is not there answers a private message after a moment, if they and the guest are still in the room.
    function answerAsFake(slug: string, who: FakeMember) {
      if (fakeReplies.has(who.guestId)) return;
      const notice: TypingNotice = {
        guestId: who.guestId,
        nickname: who.nickname,
        toGuestId: data.guestId,
        active: true,
      };
      socket.emit(TYPING_EVENT, notice);
      const timer = setTimeout(
        () => {
          fakeReplies.delete(who.guestId);
          socket.emit(TYPING_EVENT, { ...notice, active: false });
          const here = (fakeMembers.get(slug) ?? []).some(
            (fake) => fake.guestId === who.guestId,
          );

          if (
            !here ||
            data.roomSlug !== slug ||
            !socket.connected ||
            data.blockedGuestIds.includes(who.guestId)
          )
            return;

          socket.emit("dm:new", {
            id: crypto.randomUUID(),
            fromGuestId: who.guestId,
            fromNickname: who.nickname,
            fromRole: who.role,
            fromAvatar: who.avatar,
            fromPicture: who.picture,
            toGuestId: data.guestId,
            toNickname: data.nickname,
            toAvatar: data.avatar,
            ...(data.picture === undefined ? {} : { toPicture: data.picture }),
            text: crowdReply(),
            sentAt: new Date().toISOString(),
          });
        },
        1500 + Math.random() * 3000,
      );
      timer.unref();
      fakeReplies.set(who.guestId, { notice, timer });
    }

    // Live guest-involving direct messages are not stored: reactions are passed on to both people, whose
    // clients each apply it to their own copy of the message.
    socket.on("dm:react", async (payload: unknown, ack?: Ack) => {
      const reply = ackOf(ack);
      const slug = data.roomSlug;

      const toGuestId = stringField(payload, "toGuestId");

      if (
        !toGuestId ||
        toGuestId.length > MAX_GUEST_ID_LENGTH ||
        toGuestId === data.guestId
      ) {
        return reply({ ok: false, error: "invalid_recipient" });
      }

      const messageId = stringField(payload, "messageId");
      const emoji = stringField(payload, "emoji");
      const on = (payload as Record<string, unknown> | null | undefined)?.on;

      if (data.role === "member" && toGuestId.startsWith("m-")) {
        return reply({ ok: false, error: "member_inbox_required" });
      }

      if (
        !isReactionEmoji(emoji) ||
        !messageId ||
        messageId.length > 64 ||
        typeof on !== "boolean"
      ) {
        return reply({ ok: false, error: "invalid_reaction" });
      }

      if (data.blockedGuestIds.includes(toGuestId)) {
        return reply({ ok: false, error: "recipient_blocked" });
      }
      const reportError = await reportBlockError(toGuestId);
      if (reportError) return reply({ ok: false, error: reportError });

      const now = Date.now();
      const reactionWait = reactionWaitMs(data, now);

      if (reactionWait > 0) {
        return reply({
          ok: false,
          error: "rate_limited",
          retryAfterMs: reactionWait,
        });
      }

      let recipient;
      const fake = (slug ? (fakeMembers.get(slug) ?? []) : []).some(
        (who) => who.guestId === toGuestId,
      );

      if (!fake) {
        try {
          recipient = await findGuest(toGuestId);
        } catch (error) {
          log.error("Failed to look up the recipient", error);
          return reply({ ok: false, error: "unavailable" });
        }

        if (!recipient) return reply({ ok: false, error: "user_not_found" });
      }

      if (fake && data.roomSlug !== slug)
        return reply({ ok: false, error: "not_in_room" });

      if (!socket.connected || data.banned)
        return reply({ ok: false, error: "unavailable" });

      if (
        recipient &&
        ROLE_RULES[data.role].blockable &&
        (recipient.data as SocketData).blockedGuestIds.includes(data.guestId)
      ) {
        return reply({ ok: false, error: "blocked_by_recipient" });
      }

      data.reactionTimes.push(now);

      const update = {
        messageId,
        emoji,
        on,
        byGuestId: data.guestId,
        byNickname: data.nickname,
        toGuestId,
      };

      recipient?.emit("dm:reaction", update);
      socket.emit("dm:reaction", update);
      reply({ ok: true });
    });

    // Tells the guest who was blocked or unblocked, if they are here and could be blocked at all.
    async function tellBlocked(
      guestId: string,
      event: "dm:blocked" | "dm:unblocked",
    ) {
      try {
        const target = await findGuest(guestId);

        if (target && ROLE_RULES[(target.data as SocketData).role].blockable) {
          target.emit(event, {
            guestId: data.guestId,
            nickname: data.nickname,
            role: data.role,
            avatar: data.avatar,
            ...pictureOf(data),
          });
        }
      } catch (error) {
        log.error("Failed to tell a guest about a block", error);
      }
    }

    socket.on("dm:block", async (payload: unknown, ack?: Ack) => {
      const reply = ackOf(ack);
      const guestId = stringField(payload, "guestId");

      if (!guestId || guestId.length > MAX_GUEST_ID_LENGTH) {
        return reply({ ok: false, error: "invalid_request" });
      }

      const added = !data.blockedGuestIds.includes(guestId);

      if (added) {
        if (data.blockedGuestIds.length >= MAX_BLOCKED) {
          return reply({ ok: false, error: "too_many_blocked" });
        }

        data.blockedGuestIds.push(guestId);
      }

      reply({ ok: true });

      if (added) await tellBlocked(guestId, "dm:blocked");
    });

    socket.on("dm:unblock", async (payload: unknown, ack?: Ack) => {
      const reply = ackOf(ack);
      const guestId = stringField(payload, "guestId");
      if (!guestId || guestId.length > MAX_GUEST_ID_LENGTH)
        return reply({ ok: false, error: "invalid_request" });
      if (!guestId.startsWith("fake-")) {
        try {
          if (await hasPersonReport(data.guestId, guestId))
            return reply({ ok: false, error: "person_report_active" });
        } catch (error) {
          log.error("Failed to check person reports before unblocking", error);
          return reply({ ok: false, error: "unavailable" });
        }
      }
      const was = data.blockedGuestIds.includes(guestId);

      data.blockedGuestIds = data.blockedGuestIds.filter(
        (id) => id !== guestId,
      );
      reply({ ok: true });

      if (was) await tellBlocked(guestId, "dm:unblocked");
    });

    // Whether to hear from somebody who introduced themselves, and whether to hear from them again once turned away.
    // They are told how it stands, but not that it was a no: a turned-away guest is only told it is unavailable.
    socket.on("dm:respond", async (payload: unknown, ack?: Ack) => {
      const reply = ackOf(ack);
      const guestId = stringField(payload, "guestId");
      const action = stringField(payload, "action");

      if (
        !guestId ||
        guestId.length > MAX_GUEST_ID_LENGTH ||
        guestId === data.guestId ||
        (action !== "accept" && action !== "decline" && action !== "reopen")
      ) {
        return reply({ ok: false, error: "invalid_request" });
      }

      const now = Date.now();
      const wait = reactionWaitMs(data, now);

      if (wait > 0) {
        return reply({ ok: false, error: "rate_limited", retryAfterMs: wait });
      }

      data.reactionTimes.push(now);
      const without = (ids: string[]) => ids.filter((id) => id !== guestId);
      const add = (ids: string[]) =>
        [...without(ids), guestId].slice(-MAX_REMEMBERED_PARTNERS);

      if (action === "accept") {
        data.dmAccepted = add(data.dmAccepted);
        data.dmDeclined = without(data.dmDeclined);
      } else if (action === "decline") {
        data.dmDeclined = add(data.dmDeclined);
        data.dmAccepted = without(data.dmAccepted);
      } else {
        data.dmDeclined = without(data.dmDeclined);
      }

      reply({ ok: true });

      try {
        (await findGuest(guestId))?.emit("dm:contact", {
          guestId: data.guestId,
          state:
            action === "accept"
              ? "accepted"
              : action === "decline"
                ? "unavailable"
                : "pending",
        });
      } catch (error) {
        log.error("Failed to tell a guest about their request", error);
      }
    });

    // After a reconnect the guest's client, which kept the conversations, says again who it agreed to hear from and who
    // it has written to.
    socket.on("dm:restore", (payload: unknown, ack?: Ack) => {
      const ids = (field: string) => {
        const value = (payload as Record<string, unknown> | null | undefined)?.[
          field
        ];

        return Array.isArray(value)
          ? value
              .filter(
                (id): id is string =>
                  typeof id === "string" &&
                  id.length > 0 &&
                  id.length <= MAX_GUEST_ID_LENGTH,
              )
              .slice(-MAX_REMEMBERED_PARTNERS)
          : [];
      };

      data.dmAccepted = ids("accepted");
      data.dmDeclined = ids("declined");
      data.dmPartners = ids("partners");
      ackOf(ack)({ ok: true });
    });

    // A guest or a member changes who they are shown as: the name, the avatar and the age, each only when it is in the
    // payload (an age of null takes it back). Everything is checked before anything changes, and a member's change is
    // kept in their account. A moderator's name belongs to their account, so they cannot.
    socket.on("account:claim", async (payload: unknown, ack?: Ack) => {
      const reply = ackOf(ack);
      if (data.role !== "guest" || !authTokenSecret)
        return reply({ ok: false, error: "forbidden" });
      if (claiming || claimed) return reply({ ok: false, error: "forbidden" });
      const now = Date.now();
      for (const [ip, attempts] of claimAttempts) {
        if ((attempts.at(-1) ?? 0) <= now - 60_000) claimAttempts.delete(ip);
      }
      const limit = slidingWindow(
        claimAttempts.get(data.ipHash) ?? [],
        now,
        60_000,
        5,
      );
      claimAttempts.set(data.ipHash, limit.recent);
      if (limit.waitMs > 0)
        return reply({
          ok: false,
          error: "rate_limited",
          retryAfterMs: limit.waitMs,
        });
      limit.recent.push(now);
      claiming = true;
      try {
        const humanError = await verifyHuman(
          stringField(payload, "humanToken"),
          "account_claim",
          getClientIp(socket.handshake, trustedProxyHops),
        );
        if (humanError) return reply({ ok: false, error: humanError });
        await withProfileLock(`socket:${socket.id}`, async () => {
          if (!socket.connected) return;
          const account = await claimGuestAccount(
            payload,
            data,
            authTokenSecret,
          );
          claimed = true;
          reply({ ok: true, account });
        });
      } catch (error) {
        if (!(error instanceof PasswordAccountError))
          log.error("Failed to claim guest account");
        reply({
          ok: false,
          error:
            error instanceof PasswordAccountError
              ? error.message
              : "unavailable",
        });
      } finally {
        claiming = false;
      }
    });

    socket.on(PROFILE_UPDATE_EVENT, (payload: unknown, ack?: Ack) =>
      handleProfileUpdate(payload, ackOf(ack), {
        socket,
        data,
        withRoomLock,
        emitPresence,
      }),
    );

    async function tryJoinRoom(
      room: { slug: string; maxMembers?: number | null },
      waiting?: QueueEntry,
    ) {
      const { slug } = room;
      if (socket.disconnected) return "disconnected" as const;
      if (joinedRooms().includes(slug)) {
        if (slug !== data.roomSlug) {
          stopTyping();
          stopFakeReplies();
        }
        data.roomSlug = slug;
        return "already_joined" as const;
      }
      if (data.roomSlugs && data.roomSlugs.length >= MAX_JOINED_ROOMS)
        return "room_limit" as const;

      const limit = room.maxMembers;
      const respectsCapacity =
        data.role !== "moderator" || (data.admin && queueTest.enabled);

      const first = roomQueues.get(slug)?.keys().next().value;
      if (respectsCapacity && first && first !== socket.id)
        return "room_full" as const;

      if (waiting && waiting.ahead > 0) return "room_full" as const;

      if (typeof limit === "number" && respectsCapacity) {
        const members = await io.in(roomKey(slug)).fetchSockets();
        const made = fakeMembers.get(slug)?.length ?? 0;
        const participants = members.filter(
          (member) => (member.data as SocketData).role !== "moderator",
        ).length;
        if (participants + made >= limit) return "room_full" as const;
      }

      if (socket.disconnected) return "disconnected" as const;
      if (waiting && roomQueues.get(slug)?.get(socket.id) !== waiting)
        return "cancelled" as const;

      removeFromQueue(socket.id);
      if (waiting) resetIdleTimer();
      if (!data.roomSlugs) {
        socket.emit("room:joining", { roomSlug: slug });
        await leaveRoom();
      } else {
        if (data.roomSlugs.length >= MAX_JOINED_ROOMS)
          return "room_limit" as const;
        if (data.roomSlug !== slug) {
          stopTyping();
          stopFakeReplies();
        }
        data.roomSlugs.push(slug);
        socket.emit("room:joining", { roomSlug: slug });
      }
      data.roomSlug = slug;
      await socket.join(roomKey(slug));
      roomJoinedAt.set(slug, Date.now());
      return "joined" as const;
    }

    async function joinedRoom(
      slug: string,
      announce: boolean,
      includeActivity: boolean,
    ) {
      if (announce) {
        await emitPresence(slug);
        await announceJoin(slug, data);
      }

      if (data.admin && isAdminRoom(slug)) {
        socket.emit("crowd:state", { roomSlug: slug, ...crowd.state(slug) });
      }

      const activity = includeActivity
        ? await roomActivitySince(slug, null, []).catch((error) => {
            log.error("Failed to read the room activity checkpoint", error);
            return undefined;
          })
        : undefined;
      const history = await getHistory(slug, data.guestId).catch((error) => {
        log.error("Failed to read room history", error);
        return undefined;
      });
      const page = historyPage(history ?? []);
      return {
        ok: true as const,
        roomSlug: slug,
        history: page.history,
        ...(page.older ? { older: page.older } : {}),
        ...(history && activity ? { activityCursor: activity.cursor } : {}),
      };
    }

    async function joinRoom(payload: unknown, ack?: Ack, queueIfFull = false) {
      const reply = ackOf(ack);
      const slug = stringField(payload, "slug");
      const includeActivity =
        (payload as { includeActivity?: unknown } | null)?.includeActivity ===
        true;
      const room =
        (await getCachedPublicRooms()).find(
          (candidate) => candidate.slug === slug,
        ) ?? (data.admin ? adminRoomOf(slug) : undefined);

      if (!room) return reply({ ok: false, error: "room_not_found" });

      const outcome = await withRoomLock(slug, async () => {
        const outcome = await tryJoinRoom(room);
        if (outcome !== "room_full" || !queueIfFull) return outcome;

        let queue = roomQueues.get(slug);
        if (!queue?.has(socket.id)) {
          removeFromQueue(socket.id);
          queue = roomQueues.get(slug) ?? new Map<string, QueueEntry>();
          const entry: QueueEntry = {
            ahead:
              data.admin && queueTest.enabled && isAdminRoom(slug)
                ? queueTest.ahead
                : 0,
            admit: async () => {
              const result = await tryJoinRoom(room, entry);
              if (result === "room_full") return false;
              if (result === "joined") {
                socket.emit(
                  "room:joined",
                  await joinedRoom(slug, true, includeActivity),
                );
              } else {
                removeFromQueue(socket.id);
                if (result === "room_limit")
                  socket.emit("room:queue:error", {
                    roomSlug: slug,
                    error: result,
                  });
              }
              return true;
            },
          };
          queue.set(socket.id, entry);
          roomQueues.set(slug, queue);
        }
        notifyQueue(slug);
        return "queued" as const;
      });

      if (outcome === "queued") {
        const position =
          [...(roomQueues.get(slug)?.keys() ?? [])].indexOf(socket.id) +
          1 +
          (roomQueues.get(slug)?.get(socket.id)?.ahead ?? 0);
        return reply({ ok: true, queued: true, roomSlug: slug, position });
      }

      if (outcome === "room_full") {
        return reply({ ok: false, error: "room_full" });
      }
      if (outcome === "room_limit") {
        return reply({ ok: false, error: "room_limit" });
      }

      if (outcome === "disconnected" || outcome === "cancelled")
        return reply({ ok: false, error: "connection_lost" });

      reply(await joinedRoom(slug, outcome === "joined", includeActivity));
    }

    socket.on("room:join", (payload: unknown, ack?: Ack) =>
      joinRoom(payload, ack),
    );
    socket.on("room:queue:join", (payload: unknown, ack?: Ack) =>
      joinRoom(payload, ack, true),
    );

    socket.on("room:queue:leave", (_payload: unknown, ack?: Ack) => {
      removeFromQueue(socket.id);
      ackOf(ack)({ ok: true });
    });

    socket.on("room:select", (payload: unknown, ack?: Ack) => {
      const slug = stringField(payload, "slug");
      if (!data.roomSlugs || !data.roomSlugs.includes(slug))
        return ackOf(ack)({ ok: false, error: "not_in_room" });
      if (slug !== data.roomSlug) {
        stopTyping();
        stopFakeReplies();
        data.roomSlug = slug;
      }
      ackOf(ack)({ ok: true });
    });

    socket.on("room:leave", async (payload: unknown, ack?: Ack) => {
      removeFromQueue(socket.id);
      const slug = data.roomSlugs
        ? stringField(payload, "slug")
        : data.roomSlug;
      if (data.roomSlugs && (!slug || !data.roomSlugs.includes(slug)))
        return ackOf(ack)({ ok: false, error: "not_in_room" });
      await leaveRoom(slug);
      if (typeof ack === "function") ack({ ok: true });
    });

    // The testing tools of an admin. Anybody else is told no, as if there were nothing to ask for.
    function adminTool(
      event: string,
      run: (
        slug: string,
        payload: unknown,
      ) => Promise<string | void> | string | void,
      { inTestRoom = true }: { inTestRoom?: boolean } = {},
    ) {
      socket.on(event, async (payload: unknown, ack?: Ack) => {
        const reply = ackOf(ack);

        if (!data.admin) return reply({ ok: false, error: "forbidden" });

        // A test room can be named, to use the tools from outside it.
        const named = stringField(payload, "slug");
        const slug = isAdminRoom(named) ? named : (data.roomSlug ?? "");

        if (inTestRoom && !isAdminRoom(slug)) {
          return reply({ ok: false, error: "not_in_test_room" });
        }

        const failure = await run(slug, payload);

        reply(failure ? { ok: false, error: failure } : { ok: true });
      });
    }

    adminTool(
      "admin:queue:settings",
      (_slug, payload) => {
        const { enabled, ahead } = (payload ?? {}) as {
          enabled?: unknown;
          ahead?: unknown;
        };
        if (
          typeof enabled !== "boolean" ||
          typeof ahead !== "number" ||
          !Number.isSafeInteger(ahead) ||
          ahead < 0 ||
          ahead > 1000
        )
          return "invalid_request";
        queueTest = { enabled, ahead };
        socket.emit("admin:queue:state", queueTest);
        for (const [slug, queue] of roomQueues) {
          const entry = queue.get(socket.id);
          if (!entry) continue;
          entry.ahead = enabled && isAdminRoom(slug) ? ahead : 0;
          notifyQueue(slug);
          drainQueue(slug);
        }
      },
      { inTestRoom: false },
    );

    adminTool(
      "admin:moderator:act",
      (_slug, payload) => {
        const enabled = (payload as { enabled?: unknown } | null)?.enabled;
        if (typeof enabled !== "boolean") return "invalid_request";
        actAsModerator = enabled;
        socket.emit("admin:moderator:state", { enabled });
      },
      { inTestRoom: false },
    );

    adminTool("admin:queue:advance", (slug) =>
      withRoomLock(slug, async () => {
        const entry = roomQueues.get(slug)?.get(socket.id);
        if (!queueTest.enabled || !entry) return "invalid_request";
        if (entry.ahead > 0) {
          entry.ahead -= 1;
          notifyQueue(slug);
        } else {
          const made = fakeMembers.get(slug) ?? [];
          const who = made.at(-1);
          if (who) {
            fakeMembers.set(slug, made.slice(0, -1));
            crowd.release(slug, who.guestId);
            announceFake(slug, "left", who);
            await emitPresence(slug);
          }
        }
        drainQueue(slug);
      }),
    );

    adminTool("admin:room:limit", (slug, payload) =>
      withRoomLock(slug, async () => {
        const maxMembers = (payload as { maxMembers?: unknown } | null)
          ?.maxMembers;
        const room = adminRoomOf(slug);
        if (
          !room ||
          typeof maxMembers !== "number" ||
          !Number.isSafeInteger(maxMembers) ||
          maxMembers < 1 ||
          maxMembers > 1000
        )
          return "invalid_room_limit";
        if (maxMembers < (await peopleIn(slug)))
          return "room_limit_below_occupancy";
        room.maxMembers = maxMembers;
        io.to(ADMIN_KEY).emit("admin:rooms", { rooms: adminRooms });
        drainQueue(slug);
      }),
    );

    // How many more people the room has room for; a room with no limit takes five at a time.
    async function freeSeats(slug: string): Promise<number> {
      const seats = await seatsLeft(slug);
      const state = crowd.state(slug);
      const pending = Math.max(0, state.target - state.people);
      return Number.isFinite(seats) ? Math.max(0, seats - pending) : 5;
    }

    async function addFake(
      slug: string,
      count: number,
      role: FakeMember["role"] = "guest",
    ): Promise<string | void> {
      const seats = Math.min(count, await freeSeats(slug));

      if (seats <= 0) return "room_full";

      for (let i = 0; i < seats; i++) {
        const made = fakeMembers.get(slug) ?? [];
        const real = (await io.in(roomKey(slug)).fetchSockets()).map(
          (member) => (member.data as SocketData).nickname,
        );
        const who = fakeMember([...made.map((m) => m.nickname), ...real], role);

        fakeMembers.set(slug, [...made, who]);
        announceFake(slug, "joined", who);
      }

      await emitPresence(slug);
    }

    adminTool("admin:fake:add", (slug, payload) =>
      withRoomLock(slug, async () => {
        const role =
          (payload as { role?: unknown } | null)?.role ??
          crowd.state(slug).role;
        if (role !== "guest" && role !== "member") return "invalid_role";
        return addFake(slug, 1, role);
      }),
    );

    adminTool("admin:fake:fill", (slug, payload) =>
      withRoomLock(slug, async () => {
        const role =
          (payload as { role?: unknown } | null)?.role ??
          crowd.state(slug).role;
        if (role !== "guest" && role !== "member") return "invalid_role";
        const seats = await freeSeats(slug);

        if (seats <= 0) return "room_full";

        return addFake(slug, seats, role);
      }),
    );

    adminTool("admin:fake:scenario", (slug, payload) =>
      withRoomLock(slug, async () => {
        const {
          ids,
          roomMessages = [],
          ownRoomMessages = [],
        } = (payload ?? {}) as {
          ids?: unknown;
          roomMessages?: unknown;
          ownRoomMessages?: unknown;
        };
        if (
          !Array.isArray(ids) ||
          ids.length < 1 ||
          ids.length > 20 ||
          !Array.isArray(roomMessages) ||
          (roomMessages.length !== 0 &&
            (slug !== "admin-lab" ||
              ids.length < roomMessages.length ||
              (roomMessages.length !== 3 && roomMessages.length !== 20) ||
              !roomMessages.every(
                (text) =>
                  typeof text === "string" &&
                  text.trim().length > 0 &&
                  text.length <= 500,
              ))) ||
          !Array.isArray(ownRoomMessages) ||
          (ownRoomMessages.length !== 0 &&
            (slug !== "admin-lab" ||
              roomMessages.length !== 20 ||
              ownRoomMessages.length !== 2 ||
              !ownRoomMessages.every(
                (text) =>
                  typeof text === "string" &&
                  text.trim().length > 0 &&
                  text.length <= 500,
              ))) ||
          !ids.every(
            (id): id is string =>
              typeof id === "string" &&
              /^fake-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
                id,
              ),
          ) ||
          new Set(ids).size !== ids.length
        )
          return "invalid_request";
        const made = fakeMembers.get(slug) ?? [];
        if (ids.some((id) => made.some((person) => person.guestId === id)))
          return "invalid_request";
        const state = crowd.state(slug);
        const pending = Math.max(0, state.target - state.people);
        if ((await seatsLeft(slug)) - pending < ids.length) return "room_full";
        const real = (await io.in(roomKey(slug)).fetchSockets()).map(
          (member) => (member.data as SocketData).nickname,
        );
        const added: FakeMember[] = [];
        for (const id of ids) {
          const who = {
            ...fakeMember(
              [...made, ...added].map((person) => person.nickname).concat(real),
              "member",
            ),
            guestId: id,
          };
          added.push(who);
        }
        fakeMembers.set(slug, [...made, ...added]);
        added.forEach((who) => announceFake(slug, "joined", who));
        await emitPresence(slug);
        const scenarioMessages: {
          who: FakeMember | SocketData | undefined;
          text: string;
        }[] = roomMessages.map((text, index) => ({ who: added[index], text }));
        if (ownRoomMessages.length) {
          scenarioMessages.splice(3, 0, {
            who: data,
            text: ownRoomMessages[0],
          });
          scenarioMessages.splice(13, 0, {
            who: data,
            text: ownRoomMessages[1],
          });
        }
        for (const { who, text } of scenarioMessages) {
          if (!who) {
            log.error("Scenario message has no simulated author");
            return "scenario_message_failed";
          }
          const message = {
            id: crypto.randomUUID(),
            roomSlug: slug,
            guestId: who.guestId,
            nickname: who.nickname,
            role: who.role,
            ...(who === data && !actAsModerator
              ? { moderatorStyle: false }
              : {}),
            avatar: who.avatar,
            picture: who.picture,
            text,
            sentAt: new Date().toISOString(),
          };
          let activityCursor: string;
          try {
            activityCursor = await recordMessage({ ...message, ipHash: "" });
          } catch (error) {
            log.error("Failed to record a scenario message", error);
            return "scenario_message_failed";
          }
          io.to(roomKey(slug)).emit("message:new", {
            ...message,
            ...(activityCursor ? { activityCursor } : {}),
          });
          crowd.heard(slug, message);
        }
      }),
    );

    adminTool("admin:fake:remove", async (slug) => {
      const made = fakeMembers.get(slug) ?? [];
      const who = made[made.length - 1];

      if (!who) return "nobody";

      if (
        crowdTyping
          .get(slug)
          ?.notices.some((notice) => notice.guestId === who.guestId)
      )
        stopCrowdTyping(slug);
      fakeMembers.set(slug, made.slice(0, -1));
      crowd.release(slug, who.guestId);
      announceFake(slug, "left", who);
      await emitPresence(slug);
    });

    adminTool("admin:fake:clear", (slug) =>
      withRoomLock(slug, async () => {
        stopCrowdTyping(slug);
        await crowd.stop(slug);
        fakeMembers.delete(slug);
        await emitPresence(slug);
      }),
    );

    adminTool("admin:lab:reset", (slug) =>
      withRoomLock(slug, async () => {
        try {
          await clearHistory(slug);
        } catch (error) {
          log.error("Failed to clear test room history", error);
          return "unavailable";
        }
        stopCrowdTyping(slug);
        await crowd.stop(slug);
        fakeMembers.delete(slug);
        io.to(roomKey(slug)).emit("room:history:cleared", { roomSlug: slug });
        await emitPresence(slug);
      }),
    );

    // A crowd takes no more than the room holds.
    const peopleOf = (slug: string, payload: unknown) => {
      const people = Number((payload as { people?: unknown } | null)?.people);
      const limit = adminRoomOf(slug)?.maxMembers;

      return Number.isInteger(people) &&
        people >= 1 &&
        people <= Math.min(limit ?? MAX_CROWD, MAX_CROWD)
        ? people
        : undefined;
    };

    // The crowd: people who write and react by themselves, started, paused and stopped from the admin's menu.
    adminTool("admin:crowd:role", (slug, payload) => {
      const role = (payload as { role?: unknown } | null)?.role;
      if (role !== "guest" && role !== "member") return "invalid_role";
      return crowd.setRole(slug, role);
    });

    adminTool("admin:crowd:add", (slug, payload) => {
      const people = peopleOf(slug, payload);
      if (
        !people ||
        typeof (payload as { people?: unknown } | null)?.people !== "number"
      )
        return "invalid_people";
      const role = (payload as { role?: unknown } | null)?.role;
      if (role !== "guest" && role !== "member") return "invalid_role";
      return crowd.add(slug, people, role);
    });
    adminTool("admin:crowd:start", (slug, payload) => {
      const people = peopleOf(slug, payload);

      return people
        ? withRoomLock(slug, () => crowd.start(slug, people))
        : "invalid_people";
    });

    adminTool("admin:crowd:people", (slug, payload) => {
      const people = peopleOf(slug, payload);

      return people
        ? withRoomLock(slug, () => crowd.setPeople(slug, people))
        : "invalid_people";
    });

    adminTool("admin:crowd:typing", (slug, payload) => {
      const { room, direct } = (payload ?? {}) as {
        room?: unknown;
        direct?: unknown;
      };
      const people = fakeMembers.get(slug) ?? [];
      if (
        typeof room !== "number" ||
        typeof direct !== "number" ||
        !Number.isSafeInteger(room) ||
        !Number.isSafeInteger(direct) ||
        room < 0 ||
        direct < 0 ||
        room + direct > people.length ||
        room + direct > MAX_CROWD
      )
        return "invalid_people";
      stopCrowdTyping(slug);
      if (room + direct === 0) return;
      const notices: TypingNotice[] = people
        .slice(0, room + direct)
        .map((who, index) => ({
          guestId: who.guestId,
          nickname: who.nickname,
          active: true,
          ...(index < direct
            ? { toGuestId: data.guestId }
            : { roomSlug: slug }),
        }));
      const refresh = setInterval(() => notices.forEach(emitCrowdTyping), 1500);
      const end = setTimeout(() => stopCrowdTyping(slug), 15_000);
      refresh.unref();
      end.unref();
      crowdTyping.set(slug, { owner: socket.id, notices, refresh, end });
      notices.forEach(emitCrowdTyping);
    });

    adminTool("admin:crowd:pause", (slug) => {
      stopCrowdTyping(slug);
      return crowd.pause(slug);
    });
    adminTool("admin:crowd:resume", (slug) => crowd.resume(slug));
    adminTool("admin:crowd:stop", (slug) =>
      withRoomLock(slug, async () => {
        stopCrowdTyping(slug);
        return crowd.stop(slug);
      }),
    );

    socket.on("admin:kick", async (payload: unknown, ack?: Ack) => {
      const reply = ackOf(ack);
      if (!data.admin) return reply({ ok: false, error: "forbidden" });
      const reason = stringField(payload, "reason");
      if (!KICK_REASONS.includes(reason))
        return reply({ ok: false, error: "invalid_reason" });

      removeFromQueue(socket.id);
      await leaveAllRooms();
      reply({ ok: true });
      socket.emit("kicked", { reason, roomOnly: true });
    });

    socket.on("message:send", async (payload: unknown, ack?: Ack) => {
      const reply = ackOf(ack);
      const text = messageText(payload);

      const slug = data.roomSlugs
        ? stringField(payload, "roomSlug")
        : data.roomSlug;

      if (!slug || !joinedRooms().includes(slug)) {
        return reply({ ok: false, error: "not_in_room" });
      }

      if (!text || text.length > MAX_MESSAGE_LENGTH) {
        return reply({ ok: false, error: "invalid_message" });
      }

      let slowModeMs = 0;

      try {
        const room = (await getCachedPublicRooms()).find(
          (candidate) => candidate.slug === slug,
        );
        slowModeMs = (room?.slowModeSeconds ?? 0) * 1000;
      } catch (error) {
        log.error("Failed to read the room's settings", error);
        return reply({ ok: false, error: "unavailable" });
      }

      let mentions;
      try {
        mentions = text.includes("@")
          ? await mentionedPeople(slug, text)
          : undefined;
      } catch (error) {
        log.error("Failed to resolve message mentions", error);
        return reply({ ok: false, error: "unavailable" });
      }
      const quotedId = stringField(payload, "replyTo");
      // A quote that is gone by now is left out; the message itself still goes out.
      const quote =
        quotedId && quotedId.length <= 64
          ? await findQuote(slug, quotedId).catch((error) => {
              log.error("Failed to read the quoted message", error);
              return undefined;
            })
          : undefined;
      if (!joinedRooms().includes(slug))
        return reply({ ok: false, error: "not_in_room" });

      // Everything from here to the end of the check is synchronous, so two messages sent back to back cannot
      // both pass it.
      const now = Date.now();

      // The general flood limit always applies; slow mode adds a longer wait that follows the guest between rooms,
      // so hopping from room to room is no way round it.
      const waitMs = Math.max(
        floodWaitMs(data, now),
        slowModeMs > 0 && data.lastMessageAt !== undefined
          ? data.lastMessageAt + slowModeMs - now
          : 0,
      );

      if (waitMs > 0) {
        return reply({
          ok: false,
          error: "rate_limited",
          retryAfterMs: waitMs,
        });
      }

      data.recentMessageTimes.push(now);
      data.lastMessageAt = now;

      const message = {
        id: crypto.randomUUID(),
        roomSlug: slug,
        guestId: data.guestId,
        nickname: data.nickname,
        role: data.role,
        ...(data.admin && !moderating(slug) ? { moderatorStyle: false } : {}),
        avatar: data.avatar,
        ...pictureOf(data),
        text,
        ...(mentions ? { mentions } : {}),
        sentAt: new Date(now).toISOString(),
      };

      // Recorded before it is delivered, so whatever a guest has seen live is also in the history a later joiner
      // reads. The stored copy also names the sender's IP hash so a later ban can reach it; that never leaves the
      // server. Roles that ignore IP bans store none, so a ban on a shared address cannot touch their messages. A
      // Redis failure costs the history entry, not the message.
      const storedIpHash = ROLE_RULES[data.role].ignoresIpBans
        ? ""
        : data.identityHash;

      let activityCursor: string | undefined;
      try {
        activityCursor = await recordMessage({
          ...message,
          ...(quote ? { replyTo: quote } : {}),
          ipHash: storedIpHash,
        });
      } catch (error) {
        log.error("Failed to record message", error);
      }

      // A ban can land while the message is being recorded: it is neither delivered nor left in the history.
      if (data.banned) {
        await redactMessagesFrom(message.roomSlug, [data.identityHash]).catch(
          (error) =>
            log.error("Failed to replace a banned guest's message", error),
        );
        return reply({ ok: false, error: "banned" });
      }

      io.to(roomKey(message.roomSlug)).emit("message:new", {
        ...message,
        ...(quote ? { replyTo: publicQuote(quote) } : {}),
        ...(activityCursor ? { activityCursor } : {}),
      });
      crowd.heard(message.roomSlug, message);

      reply({ ok: true });
    });

    let readingHistory = false;
    socket.on("history:older", async (payload: unknown, ack?: Ack) => {
      const reply = ackOf(ack);
      const slug = data.roomSlugs
        ? stringField(payload, "roomSlug")
        : data.roomSlug;
      const before = stringField(payload, "before");

      if (!slug || !joinedRooms().includes(slug)) {
        return reply({ ok: false, error: "not_in_room" });
      }
      if (!before || before.length > 64) {
        return reply({ ok: false, error: "invalid_message" });
      }
      // One at a time: each reads the whole of the room's history.
      if (readingHistory) return reply({ ok: false, error: "unavailable" });

      readingHistory = true;
      try {
        const history = await getHistory(slug, data.guestId);
        if (!joinedRooms().includes(slug))
          return reply({ ok: false, error: "not_in_room" });
        reply({ ok: true, ...historyPage(history, before) });
      } catch (error) {
        log.error("Failed to read older room history", error);
        reply({ ok: false, error: "unavailable" });
      } finally {
        readingHistory = false;
      }
    });

    // Adds the guest's reaction to a message in their room, or removes it if they had already made it.
    socket.on("reaction:toggle", async (payload: unknown, ack?: Ack) => {
      const reply = ackOf(ack);
      const slug = data.roomSlugs
        ? stringField(payload, "roomSlug")
        : data.roomSlug;

      if (!slug || !joinedRooms().includes(slug)) {
        return reply({ ok: false, error: "not_in_room" });
      }

      const messageId = stringField(payload, "messageId");
      const emoji = stringField(payload, "emoji");

      if (!isReactionEmoji(emoji) || !messageId || messageId.length > 64) {
        return reply({ ok: false, error: "invalid_reaction" });
      }

      const now = Date.now();
      const reactionWait = reactionWaitMs(data, now);

      if (reactionWait > 0) {
        return reply({
          ok: false,
          error: "rate_limited",
          retryAfterMs: reactionWait,
        });
      }

      data.reactionTimes.push(now);

      let result;

      try {
        result = await toggleReaction(slug, messageId, emoji, {
          guestId: data.guestId,
          nickname: data.nickname,
        });
      } catch (error) {
        log.error("Failed to record a reaction", error);
        return reply({ ok: false, error: "unavailable" });
      }

      if (!result.ok) {
        return reply({
          ok: false,
          error:
            result.reason === "not_found"
              ? "message_not_found"
              : "invalid_reaction",
        });
      }

      io.to(roomKey(slug)).emit("reaction:update", {
        roomSlug: slug,
        messageId,
        reactions: result.reactions,
      });

      reply({ ok: true });
    });

    // Reports a message in a joined room. Enough different addresses hide it for everybody (at once when a moderator
    // reports it); the admin keeps a copy of what was reported, for a moderator to judge.
    socket.on("message:report", async (payload: unknown, ack?: Ack) => {
      const reply = ackOf(ack);
      const slug = data.roomSlugs
        ? stringField(payload, "roomSlug")
        : data.roomSlug;

      if (!slug || !joinedRooms().includes(slug)) {
        return reply({ ok: false, error: "not_in_room" });
      }

      const messageId = stringField(payload, "messageId");
      const messageIds =
        payload && typeof payload === "object" && "messageIds" in payload
          ? payload.messageIds
          : undefined;
      const batchKey = stringField(payload, "key");
      const reason = stringField(payload, "reason") || "other";
      const note = reportNoteSchema
        .optional()
        .safeParse(
          payload && typeof payload === "object" && "note" in payload
            ? payload.note
            : undefined,
        );

      if (
        (messageIds === undefined
          ? !messageId || messageId.length > 64
          : !Array.isArray(messageIds) ||
            messageIds.length < 1 ||
            messageIds.length > REPORT_MESSAGE_LIMIT ||
            !messageIds.every(
              (id): id is string =>
                typeof id === "string" && id.length > 0 && id.length <= 64,
            ) ||
            new Set(messageIds).size !== messageIds.length ||
            !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
              batchKey,
            )) ||
        !REPORT_REASONS.includes(reason as ReportReason) ||
        !note.success
      ) {
        return reply({ ok: false, error: "invalid_report" });
      }

      const now = Date.now();
      const { recent, waitMs } = slidingWindow(
        data.reportTimes,
        now,
        REPORT_WINDOW_MS,
        REPORTS_PER_WINDOW,
      );
      data.reportTimes = recent;

      if (waitMs > 0) {
        return reply({
          ok: false,
          error: "rate_limited",
          retryAfterMs: waitMs,
        });
      }

      data.reportTimes.push(now);

      if (Array.isArray(messageIds)) {
        try {
          const result = await reportMessages(
            slug,
            messageIds,
            { guestId: data.guestId, ipHash: data.identityHash },
            batchKey,
            {
              hideAt: env.REPORT_HIDE_THRESHOLD,
              hideNow: moderating(slug),
              report: {
                reason: reason as ReportReason,
                note: note.data || null,
                reportedAt: new Date(now).toISOString(),
              },
            },
          );
          if (!result.ok)
            return reply({
              ok: false,
              error:
                result.reason === "own"
                  ? "own_message"
                  : result.reason === "not_found"
                    ? "message_not_found"
                    : "invalid_report",
            });
          for (const report of result.reports) {
            if (report.hidden)
              io.to(roomKey(slug)).emit("message:hidden", {
                roomSlug: slug,
                id: report.id,
              });
            if (report.added)
              recordReport({
                messageId: report.id,
                roomSlug: slug,
                text: report.text,
                nickname: report.nickname,
                guestId: report.guestId,
                senderHash: report.ipHash,
                reporterCount: report.count,
                hidden: report.hidden,
                reason: reason as ReportReason,
                ...(note.data ? { note: note.data } : {}),
              });
          }
          return reply({ ok: true });
        } catch (error) {
          log.error("Failed to record message report batch", error);
          return reply({ ok: false, error: "unavailable" });
        }
      }
      let result;

      try {
        result = await reportMessage(
          slug,
          messageId,
          { guestId: data.guestId, ipHash: data.identityHash },
          {
            hideAt: env.REPORT_HIDE_THRESHOLD,
            hideNow: moderating(slug),
            report: {
              reason: reason as ReportReason,
              note: note.data || null,
              reportedAt: new Date(now).toISOString(),
            },
          },
        );
      } catch (error) {
        log.error("Failed to record a report", error);
        return reply({ ok: false, error: "unavailable" });
      }

      if (!result.ok) {
        return reply({
          ok: false,
          error: result.reason === "own" ? "own_message" : "message_not_found",
        });
      }

      const { report } = result;

      if (report.hidden) {
        io.to(roomKey(slug)).emit("message:hidden", {
          roomSlug: slug,
          id: messageId,
        });
      }

      if (report.added) {
        recordReport({
          messageId,
          roomSlug: slug,
          text: report.text,
          nickname: report.nickname,
          guestId: report.guestId,
          senderHash: report.ipHash,
          reporterCount: report.count,
          hidden: report.hidden,
          reason: reason as ReportReason,
          ...(note.data ? { note: note.data } : {}),
        });
      }

      reply({ ok: true, hidden: report.hidden });
    });

    socket.on("disconnect", (reason) => {
      stopTyping();
      stopFakeReplies();
      for (const [slug, preview] of crowdTyping) {
        if (preview.owner === socket.id) stopCrowdTyping(slug);
      }
      idleTimers.forEach(clearTimeout);
      removeFromQueue(socket.id);
      void emitDirectPresence(data.guestId).catch((error) =>
        log.error("Direct presence update failed", error),
      );

      // Socket.IO has already removed the socket from its rooms; just refresh presence for the others.
      if (joinedRooms().length > 0) {
        const graceMs = [
          "transport close",
          "transport error",
          "ping timeout",
        ].includes(reason)
          ? disconnectGraceMs
          : leaveGraceMs;
        for (const slug of joinedRooms()) {
          announceLeave(slug, data, graceMs);
          void emitPresence(slug).catch((error) =>
            log.error("Presence update failed", error),
          );
          void rememberDeparture(slug).then((remembered) => {
            if (remembered) return refreshRecentVisitors(slug);
          });
        }
      }

      // The last admin gone leaves the test rooms' people with nobody to see them.
      if (data.admin) {
        for (const { slug } of ADMIN_ROOMS) {
          if (joinedRooms().includes(slug)) continue;

          void io
            .in(roomKey(slug))
            .fetchSockets()
            .then((members) =>
              members.length === 0 ? dropShow(slug) : undefined,
            )
            .catch((error) => log.error("Presence update failed", error));
        }
      }
    });
  });

  const ageRefresh = setInterval(() => {
    const rooms = new Set<string>();
    for (const socket of io.of("/").sockets.values()) {
      const data = socket.data as SocketData;
      if (!data.birthDate) continue;
      const age = ageFromBirthDate(data.birthDate);
      if (age === data.age) continue;
      data.age = age;
      socket.emit("profile:age", { age });
      for (const slug of data.roomSlugs ??
        (data.roomSlug ? [data.roomSlug] : []))
        rooms.add(slug);
    }
    for (const slug of rooms)
      void emitPresence(slug).catch((error) =>
        log.error("Age presence update failed", error),
      );
  }, 60_000);
  ageRefresh.unref();
  httpServer.once("close", () => clearInterval(ageRefresh));

  return io;
}

// How many are in each room, across all nodes; a room nobody is in is left out.
export async function roomOccupancy(io: Server): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  const prefix = roomKey("");

  for (const socket of await io.fetchSockets()) {
    if ((socket.data as SocketData).role === "moderator") continue;
    for (const key of socket.rooms) {
      if (!key.startsWith(prefix)) continue;

      const slug = key.slice(prefix.length);
      counts.set(slug, (counts.get(slug) ?? 0) + 1);
    }
  }

  return counts;
}

// How a connected guest is shown, for the private conversations they have through the member commands.
export async function liveGuestProfile(io: Server, guestId: string) {
  const found = (await io.in(guestKey(guestId)).fetchSockets()).find(
    (member) => (member.data as SocketData).guestId === guestId,
  );
  const data = found?.data as SocketData | undefined;
  if (!data || data.role !== "guest") return undefined;
  return {
    nickname: data.nickname,
    avatar: data.avatar,
    picture: data.picture ?? null,
    age: data.age ?? null,
  };
}

// Cuts off whatever is connected as an account that has just been deleted.
export async function removeSessionConnections(
  io: Server,
  sessionId: string,
): Promise<void> {
  for (const socket of await io.fetchSockets()) {
    if ((socket.data as SocketData).sessionId !== sessionId) continue;
    socket.emit("kicked", { reason: "invalid_token" });
    const local = io.sockets.sockets.get(socket.id);
    if (local) disconnectSocket(local);
    else socket.disconnect(true);
  }
}

export async function removeAccountConnections(
  io: Server,
  memberId: number,
): Promise<void> {
  let recentRooms: string[] = [];
  let recentFailure: unknown;
  try {
    recentRooms = await forgetRecentVisitor(memberGuestId(memberId));
  } catch (error) {
    recentFailure = error;
  }

  for (const socket of await io.fetchSockets()) {
    if ((socket.data as SocketData).memberId !== memberId) continue;

    socket.emit("kicked", { reason: "invalid_token" });
    const local = io.sockets.sockets.get(socket.id);
    if (local) disconnectSocket(local);
    else socket.disconnect(true);
  }

  for (const slug of recentRooms) await publishRecentVisitors(io, slug);
  if (recentFailure) throw recentFailure;
}

export async function enforceMembers(
  io: Server,
  memberIds: number[],
): Promise<void> {
  const allowed = new Set(memberIds);

  for (const socket of io.sockets.sockets.values()) {
    const { memberId } = socket.data as SocketData;

    if (memberId === undefined || allowed.has(memberId)) continue;

    socket.emit("kicked", { reason: "invalid_token" });
    disconnectSocket(socket);
  }
}

// Cuts off signed-in accounts that may no longer moderate, even though their token has not expired. Like bans, every
// node does this for its own connections.
export async function enforceModerators(
  io: Server,
  moderatorIds: number[],
): Promise<void> {
  const allowed = new Set(moderatorIds);

  for (const socket of io.sockets.sockets.values()) {
    const { accountId } = socket.data as SocketData;

    if (accountId === undefined || allowed.has(accountId)) continue;

    socket.emit("kicked", { reason: "invalid_token" });
    disconnectSocket(socket);
  }
}

// Makes a ban reach what is already in the chat: guests of this node who are banned are disconnected, and their
// remembered messages are replaced with placeholders that the rest of the room is told about. Every node runs this
// for its own guests; replacing in Redis is atomic, so whichever node gets there first reports the stored ids.
export async function enforceBans(
  io: Server,
  bannedHashes: string[],
): Promise<void> {
  if (bannedHashes.length === 0) return;

  const banned = new Set(bannedHashes);
  const removedGuestsByRoom = new Map<string, string[]>();

  for (const socket of io.sockets.sockets.values()) {
    const data = socket.data as SocketData;
    if (
      (!banned.has(data.ipHash) && !banned.has(data.identityHash)) ||
      ROLE_RULES[data.role].ignoresIpBans
    ) {
      continue;
    }

    for (const slug of data.roomSlugs ??
      (data.roomSlug ? [data.roomSlug] : [])) {
      removedGuestsByRoom.set(slug, [
        ...(removedGuestsByRoom.get(slug) ?? []),
        data.guestId,
      ]);
    }

    data.banned = true;
    io.to(directWatchKey(data.guestId)).emit("dm:redacted", {
      guestIds: [data.guestId],
    });
    socket.emit("kicked", { reason: "banned" });
    disconnectSocket(socket);
  }

  for (const room of await getCachedPublicRooms()) {
    try {
      const ids = await redactMessagesFrom(room.slug, bannedHashes);
      // Their older messages may still be on screens although the history no longer holds them.
      const guestIds = removedGuestsByRoom.get(room.slug) ?? [];

      if (ids.length > 0 || guestIds.length > 0) {
        io.to(roomKey(room.slug)).emit("message:redacted", {
          roomSlug: room.slug,
          ids,
          guestIds,
        });
      }
    } catch (error) {
      log.error("Failed to replace messages", error, { room: room.slug });
    }
    try {
      await publishRecentVisitors(io, room.slug);
    } catch (error) {
      log.error("Failed to update recent room visitors", error, {
        room: room.slug,
      });
      io.to(roomKey(room.slug)).emit("room:recent:error", {
        roomSlug: room.slug,
      });
    }
  }
}

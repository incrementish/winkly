import express from "express";
import rateLimit from "express-rate-limit";
import {
  memberCommandSchema,
  memberReplySchema,
  type MemberCommand,
  type MemberProfile,
  type MemberReply,
} from "../../../shared/memberProtocol.mjs";
import { env } from "./env.js";
import { hashIdentifier, hashMember, memberGuestId } from "./identity.js";
import { isBanned } from "./bans.js";
import { log } from "./log.js";
import { memberIdOfTag } from "./members.js";
import { isReactionEmoji } from "./reactions.js";
import { verifyToken } from "./tokens.js";
import { redis } from "./redis.js";
import { verifyResume } from "./resume.js";
import {
  deletePersonReports,
  fetchPersonReports,
  hasPersonReport,
  savePersonReport,
} from "./payloadClient.js";
import {
  ContactError,
  guestContactAction,
  mergeBlocked,
  mergeInbox,
  type ContactDirectory,
} from "./guestContacts.js";

export async function requestMemberAction(
  command: MemberCommand,
  actor?: number,
  timeoutMs = 10000,
) {
  const response = await fetch(`${env.PAYLOAD_URL}/api/member-actions`, {
    method: "POST",
    headers: {
      Authorization: `admins API-Key ${env.PAYLOAD_SERVICE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ actor, command }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    const body: unknown = await response.json();
    const code =
      body &&
      typeof body === "object" &&
      "error" in body &&
      typeof body.error === "string"
        ? body.error
        : "unavailable";
    throw new MemberFeatureError(code, response.status);
  }
  return memberReplySchema.parse(await response.json());
}

class MemberFeatureError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function publicReply(reply: MemberReply): MemberReply {
  const profile = (value: MemberProfile): MemberProfile => {
    const id = Number(value.id);
    if (!Number.isSafeInteger(id) || id <= 0)
      throw new Error("Invalid member profile identity");
    return { ...value, id: memberGuestId(id) };
  };
  switch (reply.kind) {
    case "profile":
      return { ...reply, profile: profile(reply.profile) };
    case "conversation":
      return { ...reply, profile: profile(reply.profile) };
    case "inbox":
      return {
        ...reply,
        requests: reply.requests.map((request) => ({
          ...request,
          profile: profile(request.profile),
        })),
        conversations: reply.conversations.map(profile),
      };
    case "private-chats":
      return {
        ...reply,
        chats: reply.chats.map((chat) => ({
          ...chat,
          profile: profile(chat.profile),
        })),
      };
    case "blocked":
      return {
        ...reply,
        people: reply.people.map((person) => ({
          ...person,
          profile: profile(person.profile),
        })),
      };
    case "favorites":
      return { ...reply, people: reply.people.map(profile) };
    case "ok":
      return reply;
    case "unread":
      return reply;
    case "person-reports":
      throw new Error("Unexpected person reports from member service");
  }
}

export interface GuestSnapshot {
  nickname: string;
  avatar: string;
  picture: string | null;
  age: number | null;
}

// Somebody connected as a guest, as they are shown now; undefined when they are not connected.
export type GuestLookup = (
  guestId: string,
) => Promise<GuestSnapshot | undefined>;

const snapshotKey = (guestId: string) => `chatter:gc:p:${guestId}`;
const SNAPSHOT_TTL_SECONDS = 2 * 24 * 60 * 60;

// A guest who has gone is still shown as they were, for the conversations they had.
export function createContactDirectory(lookup?: GuestLookup): ContactDirectory {
  return {
    async party(id) {
      if (id.startsWith("m-")) {
        const memberId = await memberIdOfTag(id);
        if (!memberId) return undefined;
        const { profile } = await requestMemberAction(
          { action: "profile", target: memberId },
          memberId,
        ).then((reply) => {
          if (reply.kind !== "profile") throw new Error("Unexpected reply");
          return reply;
        });
        return {
          nickname: profile.nickname,
          avatar: profile.avatar,
          picture: profile.picture,
          age: profile.age,
          bio: profile.bio,
          interests: profile.interests,
          languages: profile.languages,
          cityRegion: profile.cityRegion,
        };
      }
      const live = await lookup?.(id);
      if (live) {
        await redis.set(
          snapshotKey(id),
          JSON.stringify(live),
          "EX",
          SNAPSHOT_TTL_SECONDS,
        );
      }
      const known =
        live ??
        (await redis
          .get(snapshotKey(id))
          .then((raw) =>
            raw ? (JSON.parse(raw) as GuestSnapshot) : undefined,
          ));
      return known
        ? {
            nickname: known.nickname,
            avatar: known.avatar,
            picture: known.picture,
            age: known.age,
            bio: "",
            interests: [],
            languages: [],
            cityRegion: "",
          }
        : undefined;
    },
  };
}

const GUEST_ID =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const MODERATOR_ID = /^mod-[a-f0-9]{32}$/;

export function createMemberFeaturesRouter(
  secret: string,
  options: { guests?: GuestLookup } = {},
) {
  const router = express.Router();
  const directory = createContactDirectory(options.guests);
  router.post(
    "/members",
    async (req, res, next) => {
      const header = req.get("authorization") ?? "";
      if (header.startsWith("Guest ")) {
        const separator = header.indexOf(".");
        const guestId = header.slice(6, separator);
        const guestSecret = header.slice(separator + 1);
        try {
          if (
            separator > 0 &&
            (GUEST_ID.test(guestId) || MODERATOR_ID.test(guestId)) &&
            (await verifyResume(guestId, guestSecret))
          ) {
            res.locals.guestId = guestId;
            res.locals.staffReportOnly = MODERATOR_ID.test(guestId);
            return next();
          }
        } catch (error) {
          log.error("Guest authentication failed", error);
          return void res.status(503).json({ error: "unavailable" });
        }
        return void res.status(401).json({ error: "invalid_token" });
      }
      const claims = header.startsWith("Bearer ")
        ? verifyToken(header.slice(7), { secret })
        : undefined;
      if (!secret || claims?.role !== "member")
        return void res.status(401).json({ error: "invalid_token" });
      res.locals.memberId = claims.sub;
      next();
    },
    rateLimit({
      windowMs: 60000,
      limit: 120,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: { error: "member_message_limit" },
      keyGenerator: (_req, res) => {
        const guest: unknown = res.locals.guestId;
        if (typeof guest === "string") return `guest:${guest}`;
        const actor: unknown = res.locals.memberId;
        if (typeof actor !== "number")
          throw new Error("Missing authenticated member identity");
        return `member:${actor}`;
      },
    }),
    express.json({ limit: "16kb" }),
    rateLimit({
      windowMs: 60000,
      limit: 5,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: { error: "rate_limited" },
      skip: (req) => req.body?.action !== "report-person",
      keyGenerator: (_req, res) => {
        const guest: unknown = res.locals.guestId;
        if (typeof guest === "string") return `guest:${guest}`;
        const actor: unknown = res.locals.memberId;
        if (typeof actor !== "number")
          throw new Error("Missing authenticated member identity");
        return `member:${actor}`;
      },
    }),
    async (req, res) => {
      const guest: unknown = res.locals.guestId;
      const actor: unknown = res.locals.memberId;
      if (typeof guest !== "string" && typeof actor !== "number")
        return void res.status(401).json({ error: "invalid_token" });
      const parsed = memberCommandSchema.safeParse(req.body);
      if (!parsed.success || parsed.data.action === "prune")
        return void res.status(400).json({ error: "invalid_member_request" });
      if (
        res.locals.staffReportOnly &&
        parsed.data.action !== "report-person" &&
        parsed.data.action !== "person-reports" &&
        parsed.data.action !== "withdraw-person-report"
      )
        return void res.status(403).json({ error: "forbidden" });
      if (parsed.data.action === "react" && !isReactionEmoji(parsed.data.emoji))
        return void res.status(400).json({ error: "invalid_member_request" });
      try {
        let command = parsed.data;
        if (command.action === "send" || command.action === "introduction") {
          if (!req.ip) throw new Error("Missing member request address");
          const bans = await Promise.all([
            typeof actor === "number"
              ? isBanned(hashMember(actor))
              : Promise.resolve(false),
            isBanned(hashIdentifier(req.ip)),
          ]);
          if (bans.some(Boolean))
            return void res.status(403).json({ error: "banned" });
        }
        const inGuestStore = (value: string) =>
          GUEST_ID.test(value) ||
          (typeof guest === "string" && value.startsWith("m-"));
        if (command.action === "person-reports") {
          const reporter =
            typeof guest === "string"
              ? guest
              : typeof actor === "number"
                ? memberGuestId(actor)
                : undefined;
          if (!reporter) throw new Error("Missing authenticated identity");
          const now = new Date();
          const result = await fetchPersonReports(reporter, command.page);
          return void res.json({
            kind: "person-reports",
            ...result,
            now: now.getTime(),
          });
        }
        if (command.action === "report-person") {
          if (typeof command.target !== "string" || command.target === "self")
            return void res
              .status(400)
              .json({ error: "invalid_member_target" });
          let reporter: string;
          if (typeof guest === "string") reporter = guest;
          else if (typeof actor === "number") reporter = memberGuestId(actor);
          else throw new Error("Missing authenticated identity");
          if (command.target === reporter)
            return void res
              .status(400)
              .json({ error: "invalid_member_target" });
          const targetMember = command.target.startsWith("m-")
            ? await memberIdOfTag(command.target)
            : undefined;
          if (command.target.startsWith("m-") && !targetMember)
            return void res.status(404).json({ error: "member_not_found" });
          const person = await directory.party(command.target);
          if (!person)
            return void res.status(404).json({ error: "member_not_found" });
          await savePersonReport({
            key: `${reporter}:${command.key}`,
            reporter,
            target: command.target,
            ...(targetMember ? { targetMember } : {}),
            nickname: person.nickname,
            reason: command.reason,
            ...(command.note ? { note: command.note } : {}),
          });
          if (typeof guest === "string" || inGuestStore(command.target)) {
            await guestContactAction(
              reporter,
              { action: "block", target: command.target },
              directory,
            );
          } else {
            if (typeof actor !== "number" || !targetMember)
              throw new Error("Missing member identity");
            await requestMemberAction(
              { action: "block", target: targetMember },
              actor,
            );
          }
          return void res.json({ kind: "ok", now: Date.now() });
        }
        if (
          command.action === "withdraw-person-report" ||
          command.action === "unblock" ||
          command.action === "send" ||
          command.action === "introduction" ||
          command.action === "react"
        ) {
          if (typeof command.target !== "string" || command.target === "self")
            return void res
              .status(400)
              .json({ error: "invalid_member_target" });
          const reporter =
            typeof guest === "string"
              ? guest
              : typeof actor === "number"
                ? memberGuestId(actor)
                : undefined;
          if (!reporter) throw new Error("Missing authenticated identity");
          if (reporter === command.target)
            return void res
              .status(400)
              .json({ error: "invalid_member_target" });
          if (command.action === "withdraw-person-report") {
            await deletePersonReports(reporter, command.target);
            if (await hasPersonReport(reporter, command.target))
              return void res
                .status(409)
                .json({ error: "person_report_active" });
            if (typeof guest === "string" || inGuestStore(command.target)) {
              await guestContactAction(
                reporter,
                { action: "unblock", target: command.target },
                directory,
              );
            } else {
              if (typeof actor !== "number")
                throw new Error("Missing member identity");
              const target = await memberIdOfTag(command.target);
              if (target)
                await requestMemberAction({ action: "unblock", target }, actor);
            }
            return void res.json({ kind: "ok", now: Date.now() });
          }
          if (await hasPersonReport(reporter, command.target))
            return void res.status(409).json({ error: "person_report_active" });
          if (
            command.action !== "unblock" &&
            (await hasPersonReport(command.target, reporter))
          )
            return void res
              .status(409)
              .json({ error: "member_contact_unavailable" });
        }
        if (typeof guest === "string") {
          // Keeps the guest's own profile, as other people see it, to hand to somebody after they have gone.
          await directory.party(guest);
          return void res.json(
            await guestContactAction(guest, command, directory),
          );
        }
        if (typeof actor !== "number") throw new Error("Missing identity");
        if (
          "target" in command &&
          typeof command.target === "string" &&
          inGuestStore(command.target)
        )
          return void res.json(
            await guestContactAction(memberGuestId(actor), command, directory),
          );
        if ("target" in command) {
          if (typeof command.target !== "string")
            return void res
              .status(400)
              .json({ error: "invalid_member_target" });
          const target =
            command.target === "self" || command.target === memberGuestId(actor)
              ? actor
              : await memberIdOfTag(command.target);
          if (!target)
            return void res.status(404).json({ error: "member_not_found" });
          command = { ...command, target };
        }
        const reply = publicReply(await requestMemberAction(command, actor));
        // Conversations with guests are kept apart, so the lists and the count take them in.
        if (
          command.action === "inbox" ||
          command.action === "private-chats" ||
          command.action === "blocked" ||
          command.action === "unread"
        ) {
          const extra = await guestContactAction(
            memberGuestId(actor),
            command,
            directory,
          );
          if (reply.kind === "inbox" && extra.kind === "inbox")
            return void res.json(mergeInbox(reply, extra));
          if (reply.kind === "private-chats" && extra.kind === "private-chats")
            return void res.json({
              ...reply,
              chats: [...reply.chats, ...extra.chats],
              nextPage: reply.nextPage || extra.nextPage,
            });
          if (reply.kind === "blocked" && extra.kind === "blocked")
            return void res.json(mergeBlocked(reply, extra));
          if (reply.kind === "unread" && extra.kind === "unread")
            return void res.json({
              ...reply,
              count: reply.count + extra.count,
            });
        }
        res.json(reply);
      } catch (error) {
        if (
          (error instanceof MemberFeatureError ||
            error instanceof ContactError) &&
          error.status < 500
        )
          return void res.status(error.status).json({ error: error.message });
        log.error("Member request failed", error);
        res.status(503).json({ error: "unavailable" });
      }
    },
  );
  return router;
}

export function startMemberFeaturesPrune(): NodeJS.Timeout {
  let pruning = false;
  const prune = async () => {
    if (pruning) return;
    pruning = true;
    try {
      // The first call at startup can wait on the admin's cold start (a dev compile takes over 10s).
      await requestMemberAction({ action: "prune" }, undefined, 60000);
    } catch (error) {
      log.error("Failed to prune member messages and evidence", error);
    } finally {
      pruning = false;
    }
  };
  void prune();
  return setInterval(() => void prune(), 5 * 60 * 1000);
}

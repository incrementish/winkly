import { isRecord } from "../isRecord";
import { parseAvatar } from "./avatar";
import { parsePicture } from "./picture";
import { parseReactions, sameReactions } from "./reactions";
import { parseAge } from "../profile";
import type { Announcement, ChatMessage } from "./types";
import { messageReportSchema } from "../../../../shared/reportDetails.mjs";

export const MAX_MESSAGES = 500;

export function parseActivityCursor(value: unknown): string | undefined {
  if (
    typeof value !== "string" ||
    value.length > 53 ||
    !/^[a-f0-9-]{36}:\d+$/.test(value) ||
    !Number.isSafeInteger(Number(value.split(":")[1]))
  )
    return undefined;
  return value;
}

function placeholderFor(
  message: {
    id: string;
    roomSlug: string;
    sentAt: string;
  },
  hidden = false,
): ChatMessage {
  return {
    id: message.id,
    roomSlug: message.roomSlug,
    sentAt: message.sentAt,
    guestId: "",
    nickname: "",
    text: "",
    banned: true,
    ...(hidden ? { hidden: true } : {}),
  };
}

// The quote a reply carries; anything incomplete is no quote.
function parseQuote(value: unknown): ChatMessage["replyTo"] {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.guestId !== "string" ||
    typeof value.nickname !== "string" ||
    typeof value.text !== "string"
  )
    return undefined;
  const picture = parsePicture(value.picture);
  return {
    id: value.id,
    guestId: value.guestId,
    nickname: value.nickname,
    text: value.text,
    avatar: parseAvatar(value.avatar),
    ...(picture === undefined ? {} : { picture }),
  };
}

// A message as the server sends it: either a full message or, once its author was banned or enough people reported
// it, a bare placeholder.
export function parseMessage(value: unknown): ChatMessage | undefined {
  if (!isRecord(value)) return undefined;
  const { id, roomSlug, sentAt } = value;

  if (
    typeof id !== "string" ||
    typeof roomSlug !== "string" ||
    typeof sentAt !== "string"
  ) {
    return undefined;
  }

  if (value.banned === true) return placeholderFor({ id, roomSlug, sentAt });
  if (value.hidden === true) {
    return placeholderFor({ id, roomSlug, sentAt }, true);
  }

  const { guestId, nickname, text } = value;

  if (
    typeof guestId !== "string" ||
    typeof nickname !== "string" ||
    typeof text !== "string"
  ) {
    return undefined;
  }

  const reactions = parseReactions(value.reactions);
  const replyTo = parseQuote(value.replyTo);
  const report = messageReportSchema.safeParse(value.report);
  const activityCursor = parseActivityCursor(value.activityCursor);
  const mentions = Array.isArray(value.mentions)
    ? value.mentions.flatMap((person) => {
        if (
          !isRecord(person) ||
          typeof person.guestId !== "string" ||
          typeof person.nickname !== "string"
        )
          return [];
        const picture = parsePicture(person.picture);
        const age = parseAge(person.age);
        return [
          {
            guestId: person.guestId,
            nickname: person.nickname,
            role:
              person.role === "moderator"
                ? ("moderator" as const)
                : person.role === "member"
                  ? ("member" as const)
                  : ("guest" as const),
            avatar: parseAvatar(person.avatar),
            ...(picture === undefined ? {} : { picture }),
            ...(age === undefined ? {} : { age }),
          },
        ];
      })
    : undefined;

  return {
    id,
    roomSlug,
    guestId,
    nickname,
    text,
    sentAt,
    ...(activityCursor ? { activityCursor } : {}),
    role:
      value.role === "moderator"
        ? "moderator"
        : value.role === "member"
          ? "member"
          : "guest",
    ...(value.moderatorStyle === false ? { moderatorStyle: false } : {}),
    avatar: parseAvatar(value.avatar),
    ...(parsePicture(value.picture) === undefined
      ? {}
      : { picture: parsePicture(value.picture) }),
    ...(reactions.length > 0 ? { reactions } : {}),
    ...(mentions ? { mentions } : {}),
    ...(replyTo ? { replyTo } : {}),
    ...(report.success ? { report: report.data } : {}),
  };
}

export function parseAnnouncement(value: unknown): Announcement | undefined {
  if (!isRecord(value)) return undefined;
  const { id, text, sentAt, name } = value;

  if (
    typeof id !== "string" ||
    typeof text !== "string" ||
    typeof sentAt !== "string" ||
    typeof name !== "string"
  ) {
    return undefined;
  }

  return { id, text, sentAt, name };
}

const byTime = (a: ChatMessage, b: ChatMessage) =>
  a.sentAt < b.sentAt ? -1 : a.sentAt > b.sentAt ? 1 : 0;

// The server's remembered messages for the room, merged into what is already on screen. The same message can arrive
// both live and in the history, so ids decide what is new; timestamps keep the whole list in the order it was sent.
// A placeholder in the history wins over a copy that was delivered live: it is the newer news.
export function mergeHistory(
  existing: ChatMessage[],
  history: unknown,
  roomSlug: string,
): ChatMessage[] {
  if (!Array.isArray(history)) return existing;

  const byId = new Map(existing.map((message) => [message.id, message]));
  let changed = false;

  for (const entry of history) {
    const message = parseMessage(entry);
    if (!message || message.roomSlug !== roomSlug) continue;

    const current = byId.get(message.id);

    if (!current || (message.banned && !current.banned)) {
      byId.set(message.id, message);
      changed = true;
    } else if (
      !current.banned &&
      !message.banned &&
      (!sameReactions(current.reactions, message.reactions) ||
        (current.replyTo && !message.replyTo) ||
        (message.activityCursor &&
          message.activityCursor !== current.activityCursor) ||
        (message.report &&
          JSON.stringify(current.report) !== JSON.stringify(message.report)))
    ) {
      // The history is the newer news about who reacted.
      byId.set(message.id, {
        ...current,
        ...(message.activityCursor
          ? { activityCursor: message.activityCursor }
          : {}),
        reactions: message.reactions,
        replyTo: message.replyTo,
        report: message.report ?? current.report,
      });
      changed = true;
    }
  }

  if (!changed) return existing;

  return [...byId.values()].sort(byTime).slice(-MAX_MESSAGES);
}

// Where the latest page of a room's history leaves what is shown: whether it can be added to it (not when more was
// missed than a page holds, which would leave a hole), and how many remembered messages are older than all of it.
export function placePage(
  existing: ChatMessage[],
  history: unknown,
  older: unknown,
): { keep: boolean; older: number } {
  const count = typeof older === "number" && older > 0 ? older : 0;
  const page = Array.isArray(history)
    ? history.flatMap((entry) => parseMessage(entry) ?? [])
    : [];
  const ids = new Set(page.map((message) => message.id));
  if (
    count === 0 ||
    existing.length === 0 ||
    !existing.some((message) => ids.has(message.id))
  )
    return { keep: count === 0, older: count };
  const oldest = page[0]!.sentAt;
  return {
    keep: true,
    older: Math.max(
      0,
      count - existing.filter((message) => message.sentAt < oldest).length,
    ),
  };
}

export function strings(value: unknown): Set<string> {
  return new Set(
    Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string")
      : [],
  );
}

// The server banned someone: their messages, named by id or by the guest they were sent as, turn into placeholders.
export function applyRedaction(
  existing: ChatMessage[],
  notice: unknown,
  roomSlug: string | null,
): ChatMessage[] {
  if (!isRecord(notice) || notice.roomSlug !== roomSlug) return existing;

  const ids = strings(notice.ids);
  const guestIds = strings(notice.guestIds);
  guestIds.delete("");

  if (ids.size === 0 && guestIds.size === 0) return existing;

  return existing.map((message) => {
    if (message.banned || message.roomSlug !== roomSlug) return message;
    if (ids.has(message.id) || guestIds.has(message.guestId))
      return placeholderFor(message);
    const quote = message.replyTo;
    return quote && (ids.has(quote.id) || guestIds.has(quote.guestId))
      ? { ...message, replyTo: undefined }
      : message;
  });
}

// The server hid a message after enough reports: it turns into a placeholder, and replies no longer quote it.
export function hideMessage(
  existing: ChatMessage[],
  id: string,
  roomSlug: string | null,
): ChatMessage[] {
  if (
    !existing.some(
      (message) =>
        (message.id === id && !message.banned) || message.replyTo?.id === id,
    )
  ) {
    return existing;
  }

  return existing.map((message) => {
    if (message.banned || message.roomSlug !== roomSlug) return message;
    if (message.id === id) return placeholderFor(message, true);
    return message.replyTo?.id === id
      ? { ...message, replyTo: undefined }
      : message;
  });
}

// The server hid a message that was reported enough times.
export function applyHidden(
  existing: ChatMessage[],
  notice: unknown,
  roomSlug: string | null,
): ChatMessage[] {
  if (
    !isRecord(notice) ||
    notice.roomSlug !== roomSlug ||
    typeof notice.id !== "string"
  ) {
    return existing;
  }

  return hideMessage(existing, notice.id, roomSlug);
}

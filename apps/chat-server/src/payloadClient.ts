import { z } from "zod";
import { reportMessageReferenceSchema } from "../../../shared/reportDetails.mjs";
import type { NotificationSoundPreferences } from "../../../shared/notificationPreferences.mjs";
import {
  messageRetentionSchema,
  type MessageRetention,
} from "../../../shared/messageRetention.mjs";
import { reportReasonSchema } from "../../../shared/reportDetails.mjs";
import { ROOM_CATEGORIES } from "../../../shared/roomCategories.mjs";
import { log } from "./log.js";

import { ageFromBirthDate, parseAge } from "./age.js";
import { parseAvatar, parsePicture, type Avatar } from "./avatars.js";
import { env } from "./env.js";
import { hashMember } from "./identity.js";
import { isAdminRole } from "./roles.js";

// Payload's API-key auth header format is "<collection-slug> API-Key <key>".
const AUTH_HEADER = `admins API-Key ${env.PAYLOAD_SERVICE_API_KEY}`;

// The language Payload falls back to (`defaultLocale` in the admin's config) and the one the lobby shows when a room has
// nothing written in the visitor's language.
const DEFAULT_LANGUAGE = "en";

// A localized field as Payload returns it with `locale=all`: `{ en: ..., da: ..., de: ... }`, a language that has not been
// written holding nothing (or null). A plain string is the field in the default language.
const localizedText = z.union([
  z.string(),
  z.record(z.string(), z.string().nullish()),
]);

const textsByLanguage = (
  value: z.infer<typeof localizedText> | null | undefined,
) =>
  typeof value === "string" ? { [DEFAULT_LANGUAGE]: value } : (value ?? {});

// Only the listed fields are kept, so a field added to the collection later never reaches a public endpoint.
const publicRoomSchema = z
  .object({
    id: z.number(),
    name: localizedText,
    slug: z.string(),
    category: z.enum(ROOM_CATEGORIES).nullish(),
    isRegion: z.boolean().nullish(),
    displayOrder: z.number().int().min(1).nullish(),
    // Empty in Payload means the room has no limit.
    maxMembers: z.number().int().min(1).nullish(),
    // Seconds a guest must wait between messages; a room that leaves it empty gets the server's default.
    slowModeSeconds: z
      .number()
      .int()
      .min(1)
      .nullish()
      .transform((seconds) => seconds ?? env.DEFAULT_SLOW_MODE_SECONDS),
    description: localizedText.nullish(),
  })
  .refine(
    (room) =>
      Object.values(textsByLanguage(room.name)).some((name) => name?.trim()),
    { path: ["name"], error: "The room has no name in any language" },
  )
  .transform(({ name, description, ...room }) => {
    const names = textsByLanguage(name);
    const descriptions = textsByLanguage(description);
    const filled = (
      texts: Record<string, string | null | undefined>,
      language: string,
    ) => (texts[language]?.trim() ? texts[language] : undefined);

    const translations: Record<
      string,
      { name?: string; description?: string }
    > = {};

    for (const language of new Set([
      ...Object.keys(names),
      ...Object.keys(descriptions),
    ])) {
      if (language === DEFAULT_LANGUAGE) continue;

      const translated = {
        name: filled(names, language),
        description: filled(descriptions, language),
      };

      if (translated.name || translated.description) {
        translations[language] = {
          ...(translated.name && { name: translated.name }),
          ...(translated.description && {
            description: translated.description,
          }),
        };
      }
    }

    return {
      ...room,
      // A room nobody has named in English shows the first language that has a name.
      name:
        filled(names, DEFAULT_LANGUAGE) ??
        Object.values(names).find((text) => text?.trim()) ??
        "",
      description: filled(descriptions, DEFAULT_LANGUAGE) ?? null,
      // What the lobby shows instead of `name` and `description` in the visitor's language.
      ...(Object.keys(translations).length > 0 && { translations }),
    };
  });

// An unreadable expiry used to count as already expired, which would silently lift the ban.
const banSchema = z
  .object({
    id: z.number(),
    identifierHash: z.string().min(1).nullish(),
    memberId: z.number().int().positive().nullish(),
    reason: z.string().nullish(),
    expiresAt: z.iso.datetime({ offset: true }).nullish(),
  })
  .refine((ban) => Boolean(ban.identifierHash) !== Boolean(ban.memberId), {
    path: ["identifierHash"],
    error: "Exactly one ban target is required",
  })
  .transform(({ memberId, identifierHash, ...ban }) => ({
    ...ban,
    identifierHash: memberId ? hashMember(memberId) : identifierHash!,
  }));

export type PublicRoom = z.infer<typeof publicRoomSchema> & {
  categoryOrder?: number;
};
export type Ban = z.infer<typeof banSchema>;

const describeIssues = (error: z.ZodError) =>
  error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");

// The status says what went wrong (a 404 is "not there", a 400 can be "already taken"). `detail` is the start of what
// Payload answered, only for such checks: it can carry what was sent, so it is never logged.
export class PayloadError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly detail = "",
  ) {
    super(message);
  }
}

// A response that fails validation is rejected whole, so the caller keeps serving its last good copy.
// The message names the field only: ban hashes and reasons must not end up in logs.
async function payloadFetch<T extends z.ZodType>(
  path: string,
  schema: T,
): Promise<z.output<T>> {
  const res = await fetch(`${env.PAYLOAD_URL}${path}`, {
    headers: { Authorization: AUTH_HEADER },
  });

  if (!res.ok) {
    throw new PayloadError(
      `Payload request failed: ${res.status} ${res.statusText} (${path})`,
      res.status,
    );
  }

  const result = schema.safeParse(await res.json());

  if (!result.success) {
    throw new Error(
      `Unexpected response from Payload (${path}): ${describeIssues(result.error)}`,
    );
  }

  return result.data;
}

export async function fetchPublicRooms(): Promise<PublicRoom[]> {
  const data = await payloadFetch(
    "/api/public-rooms?limit=100&locale=all&depth=0",
    z.object({ docs: z.array(publicRoomSchema) }),
  );
  return data.docs;
}

let warnedMissingCategoryOrder = false;

export async function fetchRoomCategoryOrder() {
  try {
    const data = await payloadFetch(
      "/api/globals/room-directory-settings",
      z.object({
        categoryOrder: z
          .array(z.enum(ROOM_CATEGORIES))
          .length(ROOM_CATEGORIES.length)
          .refine((order) => new Set(order).size === ROOM_CATEGORIES.length),
      }),
    );
    return data.categoryOrder;
  } catch (error) {
    if (error instanceof PayloadError && error.status === 404) {
      if (!warnedMissingCategoryOrder) {
        log.info(
          "CMS has no category-order settings; using the original order",
        );
        warnedMissingCategoryOrder = true;
      }
      return [...ROOM_CATEGORIES];
    }
    throw error;
  }
}

export async function fetchBans(): Promise<Ban[]> {
  const data = await payloadFetch(
    "/api/bans?limit=1000",
    z.object({ docs: z.array(banSchema) }),
  );
  return data.docs;
}

export interface Account {
  id: number;
  role: string;
  displayName: string | null;
}

export async function fetchStaffAccount(id: number) {
  try {
    return await payloadFetch(
      `/api/admins/${id}?depth=0`,
      z.object({
        id: z.number(),
        role: z.string(),
        displayName: z.string().nullish(),
        email: z.string().optional(),
        avatar: z.string().nullish(),
        picture: z.string().nullish(),
        birthDate: z.string().nullish(),
      }),
    );
  } catch (error) {
    if (error instanceof PayloadError && error.status === 404) return undefined;
    throw error;
  }
}

const staffProviderSchema = z.object({
  id: z.number(),
  identity: z.string(),
  provider: z.string(),
  staff: z.number(),
});

export async function updateStaffProfile(
  id: number,
  changes: {
    displayName: string;
    avatar: Avatar;
    picture?: string;
    birthDate: string | null;
  },
): Promise<void> {
  await payloadSend("PATCH", `/api/admins/${id}`, {
    displayName: changes.displayName,
    avatar: changes.avatar,
    ...(changes.picture === undefined ? {} : { picture: changes.picture }),
    birthDate: changes.birthDate,
  });
}

export async function changeStaffPassword(
  staff: { id: number; email: string },
  currentPassword: string,
  password: string,
): Promise<boolean> {
  const login = await fetch(`${env.PAYLOAD_URL}/api/admins/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: staff.email, password: currentPassword }),
  });
  if (login.status === 401 || login.status === 403) return false;
  if (!login.ok) throw new Error("Staff password verification unavailable");
  const authenticated = z
    .object({
      token: z.string().min(1),
      user: z.object({ id: z.number(), role: z.string() }),
    })
    .parse(await login.json());
  if (
    authenticated.user.id !== staff.id ||
    !["moderator", "super-admin"].includes(authenticated.user.role)
  )
    return false;
  const changed = await fetch(`${env.PAYLOAD_URL}/api/admins/${staff.id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `JWT ${authenticated.token}`,
    },
    body: JSON.stringify({ password }),
  });
  if (!changed.ok) throw new Error("Staff password change unavailable");
  return true;
}

export async function findStaffProvider(identity: string) {
  const query = new URLSearchParams({
    "where[identity][equals]": identity,
    depth: "0",
    limit: "1",
  });
  const data = await payloadFetch(
    `/api/staff-provider-links?${query}`,
    z.object({ docs: z.array(staffProviderSchema) }),
  );
  return data.docs[0];
}

export async function fetchStaffProviders(staff: number) {
  const query = new URLSearchParams({
    "where[staff][equals]": String(staff),
    depth: "0",
    limit: "20",
  });
  const data = await payloadFetch(
    `/api/staff-provider-links?${query}`,
    z.object({ docs: z.array(staffProviderSchema) }),
  );
  return data.docs.map((link) => link.provider);
}

export async function createStaffProvider(
  staff: number,
  provider: string,
  identity: string,
): Promise<void> {
  await payloadSend("POST", "/api/staff-provider-links", {
    staff,
    provider,
    identity,
  });
}

export async function deleteStaffProvider(
  staff: number,
  provider: string,
): Promise<void> {
  const query = new URLSearchParams({
    "where[staff][equals]": String(staff),
    "where[provider][equals]": provider,
  });
  await payloadSend("DELETE", `/api/staff-provider-links?${query}`);
}

const memberProviderSchema = z.object({
  id: z.number(),
  identity: z.string(),
  provider: z.string(),
  member: z.number(),
});

export async function findMemberProvider(identity: string) {
  const query = new URLSearchParams({
    "where[identity][equals]": identity,
    depth: "0",
    limit: "1",
  });
  const data = await payloadFetch(
    `/api/member-provider-links?${query}`,
    z.object({ docs: z.array(memberProviderSchema) }),
  );
  return data.docs[0];
}

export async function fetchMemberProviderLinks(member: number) {
  const query = new URLSearchParams({
    "where[member][equals]": String(member),
    depth: "0",
    limit: "20",
  });
  const data = await payloadFetch(
    `/api/member-provider-links?${query}`,
    z.object({ docs: z.array(memberProviderSchema) }),
  );
  return data.docs;
}

export async function createMemberProvider(
  member: number,
  provider: string,
  identity: string,
): Promise<void> {
  await payloadSend("POST", "/api/member-provider-links", {
    member,
    provider,
    identity,
  });
}

export async function deleteMemberProvider(id: number): Promise<void> {
  await payloadSend("DELETE", `/api/member-provider-links/${id}`);
}

export async function fetchNotificationOwner(
  collection: "users" | "admins",
  id: number,
) {
  try {
    return await payloadFetch(
      `/api/${collection}/${id}?depth=0`,
      z.object({
        id: z.number(),
        role: z.string().optional(),
        notificationPreferences: z.unknown().optional(),
        sidebarOpen: z.boolean().nullable().optional(),
        messageRetention: messageRetentionSchema.nullable().optional(),
      }),
    );
  } catch (error) {
    if (error instanceof PayloadError && error.status === 404) return undefined;
    throw error;
  }
}

export async function saveSidebarPreference(
  collection: "users" | "admins",
  id: number,
  sidebarOpen: boolean,
): Promise<void> {
  await payloadSend("PATCH", `/api/${collection}/${id}`, { sidebarOpen });
}

export async function saveMessageRetention(
  collection: "users" | "admins",
  id: number,
  messageRetention: MessageRetention,
): Promise<void> {
  await payloadSend("PATCH", `/api/${collection}/${id}`, { messageRetention });
}

export async function saveNotificationPreferences(
  collection: "users" | "admins",
  id: number,
  notificationPreferences: NotificationSoundPreferences,
): Promise<void> {
  await payloadSend("PATCH", `/api/${collection}/${id}`, {
    notificationPreferences,
  });
}

// Payload checks the credentials itself (and locks an account after repeated failures). The service key is left
// out on purpose: the person's own password is what vouches for them. Undefined means "not accepted", whatever the
// reason, so a wrong email, a wrong password and a locked account look the same.
export async function loginAccount(
  email: string,
  password: string,
): Promise<Account | undefined> {
  const res = await fetch(`${env.PAYLOAD_URL}/api/admins/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  if (res.status === 401 || res.status === 403) return undefined;

  if (!res.ok) {
    throw new Error(`Payload login failed: ${res.status} ${res.statusText}`);
  }

  const result = z
    .object({
      user: z.object({
        id: z.number(),
        role: z.string(),
        displayName: z.string().nullish(),
      }),
    })
    .safeParse(await res.json());

  if (!result.success) {
    throw new Error(
      `Unexpected response from Payload (login): ${describeIssues(result.error)}`,
    );
  }

  const { id, role, displayName } = result.data.user;
  return { id, role, displayName: displayName ?? null };
}

export interface Moderator {
  id: number;
  avatar?: Avatar;
  picture?: string;
  birthDate?: string;
  // Moderators without a display name cannot sign in to the chat, but their names are not theirs to take either.
  name: string | null;
  // A super-admin: the chat gives them the same powers as a moderator, plus the tools for testing (see adminRooms.ts).
  admin?: boolean;
}

// The accounts that can moderate: their names so guests cannot pick one, and their ids so a removed account stops
// working before its token expires.
export async function fetchModerators(): Promise<Moderator[]> {
  const data = await payloadFetch(
    "/api/admins?where[role][in]=moderator,super-admin&limit=100&depth=0",
    z.object({
      docs: z.array(
        z.object({
          id: z.number(),
          displayName: z.string().nullish(),
          role: z.string().nullish(),
          avatar: z.string().nullish(),
          picture: z.string().nullish(),
          birthDate: z.string().nullish(),
        }),
      ),
    }),
  );

  return data.docs.map((doc) => ({
    id: doc.id,
    name: doc.displayName || null,
    ...(doc.avatar ? { avatar: parseAvatar(doc.avatar) } : {}),
    ...(parsePicture(doc.picture)
      ? { picture: parsePicture(doc.picture) }
      : {}),
    ...(doc.birthDate ? { birthDate: doc.birthDate } : {}),
    ...(isAdminRole(doc.role ?? "") ? { admin: true } : {}),
  }));
}

// One field of the terms in every language, as Payload returns it with `locale=all`: `{ en: ..., da: ..., de: ... }`. A
// language that has not been written has nothing (or null) under its code.
const perLanguage = <T extends z.ZodType>(value: T) =>
  z.record(z.string(), value.nullish());

// Before anybody has written it, Payload gives an array field as an empty list instead of the per-language object.
const sectionsPerLanguage = z.preprocess(
  (value) => (Array.isArray(value) ? {} : value),
  perLanguage(
    z.array(
      z.object({
        heading: z.string(),
        paragraphs: z.string().nullish(),
        items: z.string().nullish(),
      }),
    ),
  ),
);

const legalDocumentSchema = z
  .object({
    title: perLanguage(z.string()),
    updated: perLanguage(z.string()),
    sections: sectionsPerLanguage,
  })
  .partial()
  .nullish();

// Everything optional: the global exists in Payload before anybody has written it.
const legalGlobalSchema = z.object({
  termsVersion: z.string().nullish(),
  contactEmail: z.string().nullish(),
  terms: legalDocumentSchema,
  privacy: legalDocumentSchema,
});

export type LegalGlobal = z.infer<typeof legalGlobalSchema>;

// The published terms of use and privacy policy, in all languages.
export async function fetchLegal(): Promise<LegalGlobal> {
  return payloadFetch(
    "/api/globals/legal?locale=all&depth=0",
    legalGlobalSchema,
  );
}

export const REPORT_REASONS = [
  "spam",
  "harassment",
  "sexual",
  "illegal",
  "other",
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

// What the admin keeps of a reported message, so it can be judged after the room's history has expired.
export interface ReportRecord {
  messageId: string;
  roomSlug: string;
  text: string;
  nickname: string;
  guestId: string;
  // The sender's salted address hash: a super-admin can copy it into Bans. Empty for a moderator's message.
  senderHash: string;
  reporterCount: number;
  hidden: boolean;
  reason: ReportReason;
  note?: string;
}

const reportDocSchema = z.object({
  id: z.number(),
  reasons: z.array(z.string()).nullish(),
  status: z.string().nullish(),
});

async function payloadSend(
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<unknown> {
  const res = await fetch(`${env.PAYLOAD_URL}${path}`, {
    method,
    headers: {
      Authorization: AUTH_HEADER,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  if (!res.ok) {
    throw new PayloadError(
      `Payload request failed: ${res.status} ${res.statusText} (${method} ${path.split("?")[0]})`,
      res.status,
      (await res.text().catch(() => "")).slice(0, 500),
    );
  }

  return res.json();
}

// One report document per message: the first report makes it, later ones raise the count and add the reason. The
// text and the sender are kept as they were when the message was first reported.
async function saveReportRecord(record: ReportRecord): Promise<void> {
  const find = async () => {
    const data = await payloadFetch(
      `/api/reports?where[messageId][equals]=${encodeURIComponent(record.messageId)}&limit=1&depth=0`,
      z.object({ docs: z.array(reportDocSchema) }),
    );
    return data.docs[0];
  };

  const update = (doc: z.infer<typeof reportDocSchema>) =>
    payloadSend("PATCH", `/api/reports/${doc.id}`, {
      reporterCount: record.reporterCount,
      reasons: [...new Set([...(doc.reasons ?? []), record.reason])],
      visibilityAtReport: record.hidden ? "hidden" : "visible",
      // A report already dealt with keeps its status.
      ...(record.hidden && (doc.status ?? "open") === "open"
        ? { status: "hidden" }
        : {}),
    });

  const existing = await find();

  if (existing) {
    await update(existing);
    return;
  }

  try {
    await payloadSend("POST", "/api/reports", {
      messageId: record.messageId,
      roomSlug: record.roomSlug,
      text: record.text,
      nickname: record.nickname,
      guestId: record.guestId,
      senderHash: record.senderHash,
      reporterCount: record.reporterCount,
      reasons: [record.reason],
      status: record.hidden ? "hidden" : "open",
      visibilityAtReport: record.hidden ? "hidden" : "visible",
    });
  } catch (error) {
    // Two first reports at once: the other one made the document, so this one joins it.
    const created = await find();
    if (!created) throw error;
    await update(created);
  }
}

export async function saveReport(record: ReportRecord): Promise<void> {
  await saveReportRecord(record);
  if (record.note)
    await payloadSend("POST", "/api/report-notes", {
      messageId: record.messageId,
      reason: record.reason,
      note: record.note,
    });
}

export interface PersonReportRecord {
  key: string;
  reporter: string;
  target: string;
  targetMember?: number;
  nickname: string;
  reason: ReportReason;
  note?: string;
  messages?: import("../../../shared/reportDetails.mjs").ReportMessageReference[];
}

export async function savePersonReport(
  record: PersonReportRecord,
): Promise<void> {
  const find = async () => {
    const result = await payloadFetch(
      `/api/person-reports?where[key][equals]=${encodeURIComponent(record.key)}&limit=1&depth=0`,
      z.object({
        docs: z.array(
          z.object({
            reporter: z.string(),
            target: z.string(),
            reason: reportReasonSchema.optional(),
            note: z.string().nullish(),
            messages: z.array(z.unknown()).nullish(),
          }),
        ),
      }),
    );
    return result.docs[0];
  };
  const matches = (existing: {
    reporter: string;
    target: string;
    reason?: ReportReason;
    note?: string | null;
    messages?: unknown[] | null;
  }) =>
    existing.reporter === record.reporter &&
    existing.target === record.target &&
    (existing.reason === undefined || existing.reason === record.reason) &&
    (existing.note ?? null) === (record.note ?? null) &&
    JSON.stringify(existing.messages ?? []) ===
      JSON.stringify(record.messages ?? []);
  const existing = await find();
  if (existing) {
    if (!matches(existing)) throw new Error("Person report identity mismatch");
    return;
  }
  try {
    await payloadSend("POST", "/api/person-reports", record);
  } catch (error) {
    const created = await find();
    if (!created || !matches(created)) throw error;
  }
}

export async function fetchPersonReports(reporter: string, page: number) {
  const query = new URLSearchParams({
    "where[reporter][equals]": reporter,
    sort: "-createdAt",
    limit: "25",
    page: String(page),
    depth: "0",
  });
  const result = await payloadFetch(
    `/api/person-reports?${query}`,
    z.object({
      docs: z.array(
        z.object({
          key: z.string(),
          target: z.string().min(1),
          targetMember: z.number().nullish(),
          nickname: z.string().min(1),
          reason: reportReasonSchema,
          note: z.string().nullish(),
          createdAt: z.iso.datetime(),
          messages: z.array(reportMessageReferenceSchema).nullish(),
        }),
      ),
      hasNextPage: z.boolean(),
    }),
  );
  return {
    reports: result.docs.map(
      ({
        key,
        target,
        targetMember,
        nickname,
        reason,
        note,
        createdAt,
        messages,
      }) => ({
        key,
        target,
        targetMember,
        nickname,
        reason,
        note: note ?? null,
        reportedAt: createdAt,
        ...(messages?.length ? { messages } : {}),
      }),
    ),
    nextPage: result.hasNextPage,
  };
}

export async function hasPersonReport(reporter: string, target: string) {
  const query = new URLSearchParams({
    "where[reporter][equals]": reporter,
    "where[target][equals]": target,
    limit: "1",
    depth: "0",
  });
  const result = await payloadFetch(
    `/api/person-reports?${query}`,
    z.object({ docs: z.array(z.object({ id: z.number() })) }),
  );
  return result.docs.length > 0;
}

export async function hasAcceptedMemberContact(actor: number, target: number) {
  const query = new URLSearchParams({
    "where[key][equals]": `${Math.min(actor, target)}:${Math.max(actor, target)}`,
    limit: "1",
    depth: "0",
  });
  const result = await payloadFetch(
    `/api/member-contacts?${query}`,
    z.object({
      docs: z.array(
        z.object({
          state: z.enum(["pending", "accepted", "declined"]),
          introducedAt: z.string().nullish(),
          blockedBy: z.array(z.number()).nullish(),
        }),
      ),
    }),
  );
  const contact = result.docs[0];
  return Boolean(
    contact?.state === "accepted" &&
    contact.introducedAt &&
    !contact.blockedBy?.length,
  );
}

export async function deletePersonReports(reporter: string, target: string) {
  const query = new URLSearchParams({
    "where[reporter][equals]": reporter,
    "where[target][equals]": target,
  });
  const result = z
    .object({ errors: z.array(z.unknown()) })
    .parse(await payloadSend("DELETE", `/api/person-reports?${query}`));
  if (result.errors.length)
    throw new Error("Failed to withdraw person reports");
}

// Removes the reports made before the cutoff, with the messages they kept.
export async function deleteReportsBefore(cutoff: Date): Promise<void> {
  await payloadSend(
    "DELETE",
    `/api/reports?where[createdAt][less_than]=${encodeURIComponent(cutoff.toISOString())}`,
  );
}

// A person with an account (the `users` collection). Only the chat-server writes them. `nickname` is the username (no
// spaces, never shown in the chat); `displayName` is what the chat shows, and is the username for an account made before
// display names existed.
const userSchema = z
  .object({
    id: z.number(),
    provider: z.string(),
    providerUserId: z.string(),
    passwordHash: z.string().nullish(),
    email: z.string().nullish(),
    nickname: z.string().min(1),
    nicknameKey: z.string().min(1),
    displayName: z.string().nullish(),
    displayNameChangedAt: z.string().nullish(),
    displayNameKey: z.string().nullish(),
    picture: z.string().nullish().transform(parsePicture),
    avatar: z.string().nullish().transform(parseAvatar),
    birthDate: z.string().nullish(),
    age: z
      .number()
      .nullish()
      .transform((age) => parseAge(age)),
  })
  .transform((user) => ({
    ...user,
    birthDate: user.birthDate ?? undefined,
    age: user.birthDate ? ageFromBirthDate(user.birthDate) : user.age,
    displayName: user.displayName || user.nickname,
    displayNameKey: user.displayNameKey || user.nicknameKey,
  }));

export type UserRecord = z.infer<typeof userSchema>;

export interface NewUser {
  provider: string;
  providerUserId: string;
  passwordHash?: string;
  email?: string;
  emailVerified?: boolean;
  nickname: string;
  nicknameKey: string;
  displayName: string;
  displayNameKey: string;
  picture?: string;
  avatar: Avatar;
  age?: number;
  birthDate?: string;
}

export interface UserChanges {
  provider?: string;
  providerUserId?: string;
  identity?: string;
  nickname?: string;
  nicknameKey?: string;
  displayNameChangedAt?: string;
  passwordHash?: string;
  birthDate?: string | null;
  displayName?: string;
  displayNameKey?: string;
  picture?: string;
  avatar?: Avatar;
  // null takes the age back.
  age?: number | null;
  lastLoginAt?: string;
}

const userDocSchema = z.object({ doc: userSchema });

// Whether Payload refused a write because another document already has this value in the field.
export const isTaken = (error: unknown, field: string): boolean =>
  error instanceof PayloadError &&
  error.status === 400 &&
  error.detail.includes(field);

const nameClaimErrorSchema = z.object({
  errors: z.array(
    z.object({
      data: z
        .object({
          errors: z.array(
            z.object({
              path: z.string().nullish(),
              tableName: z.string().optional(),
            }),
          ),
        })
        .optional(),
    }),
  ),
});

function isNameClaimTaken(error: unknown): boolean {
  if (!(error instanceof PayloadError) || error.status !== 400) return false;
  try {
    const result = nameClaimErrorSchema.safeParse(JSON.parse(error.detail));
    return (
      result.success &&
      result.data.errors.some((entry) =>
        entry.data?.errors.some(
          (field) => field.path === "key" && field.tableName === "users",
        ),
      )
    );
  } catch {
    return false;
  }
}

export async function findPasswordUser(
  usernameKey: string,
): Promise<UserRecord | undefined> {
  const query = new URLSearchParams({
    "where[passwordHash][exists]": "true",
    "where[nicknameKey][equals]": usernameKey,
    limit: "1",
    depth: "0",
  });
  const data = await payloadFetch(
    `/api/users?${query}`,
    z.object({ docs: z.array(userSchema) }),
  );
  return data.docs[0];
}

export async function findUserByIdentity(
  identity: string,
): Promise<UserRecord | undefined> {
  const data = await payloadFetch(
    `/api/users?where[identity][equals]=${encodeURIComponent(identity)}&limit=1&depth=0`,
    z.object({ docs: z.array(userSchema) }),
  );

  if (data.docs[0]) return data.docs[0];
  const link = await findMemberProvider(identity);
  return link ? fetchUser(link.member) : undefined;
}

// Undefined when there is no such account (it was deleted); other failures are thrown.
export async function fetchUser(id: number): Promise<UserRecord | undefined> {
  try {
    return await payloadFetch(`/api/users/${id}?depth=0`, userSchema);
  } catch (error) {
    if (error instanceof PayloadError && error.status === 404) return undefined;
    throw error;
  }
}

function parseDoc(body: unknown, what: string): UserRecord {
  const result = userDocSchema.safeParse(body);

  if (!result.success) {
    throw new Error(
      `Unexpected response from Payload (${what}): ${describeIssues(result.error)}`,
    );
  }

  return result.data.doc;
}

export async function createUser(user: NewUser): Promise<UserRecord> {
  try {
    return parseDoc(
      await payloadSend("POST", "/api/users", {
        provider: user.provider,
        providerUserId: user.providerUserId,
        identity: `${user.provider}:${user.providerUserId}`,
        ...(user.passwordHash ? { passwordHash: user.passwordHash } : {}),
        email: user.email,
        emailVerified: user.emailVerified ?? false,
        nickname: user.nickname,
        nicknameKey: user.nicknameKey,
        displayName: user.displayName,
        displayNameKey: user.displayNameKey,
        picture: user.picture,
        avatar: user.avatar,
        age: user.age,
        birthDate: user.birthDate,
        lastLoginAt: new Date().toISOString(),
      }),
      "create user",
    );
  } catch (error) {
    if (!isNameClaimTaken(error)) throw error;

    throw new PayloadError("Account name is already taken", 400, "nicknameKey");
  }
}

export async function updateUser(
  id: number,
  changes: UserChanges,
): Promise<UserRecord> {
  try {
    return parseDoc(
      await payloadSend("PATCH", `/api/users/${id}`, changes),
      "update user",
    );
  } catch (error) {
    if (!isNameClaimTaken(error)) throw error;
    throw new PayloadError("Account name is already taken", 400, "nicknameKey");
  }
}

export async function deleteUser(id: number): Promise<void> {
  await payloadSend("DELETE", `/api/users/${id}`);
}

const profilePhotoSchema = z
  .object({
    id: z.number().int(),
    key: z.string().regex(/^[a-f0-9]{32}\.webp$/),
    owner: z.number().int().nullish(),
    staffOwner: z.number().int().nullish(),
    bytes: z.number().int().positive(),
  })
  .refine((photo) => (photo.owner != null) !== (photo.staffOwner != null));
export type ProfilePhoto = z.infer<typeof profilePhotoSchema>;

export async function fetchProfilePhoto(
  key: string,
): Promise<ProfilePhoto | undefined> {
  const data = await payloadFetch(
    `/api/profile-photos?depth=0&limit=1&where[key][equals]=${encodeURIComponent(key)}`,
    z.object({ docs: z.array(profilePhotoSchema) }),
  );
  return data.docs[0];
}

export async function createProfilePhoto(
  photo: { key: string; bytes: number } & (
    { owner: number } | { staffOwner: number }
  ),
): Promise<void> {
  const result = z
    .object({ doc: profilePhotoSchema })
    .safeParse(await payloadSend("POST", "/api/profile-photos?depth=0", photo));
  if (!result.success)
    throw new Error("Payload returned an invalid profile-photo record");
}

export async function deleteOtherProfilePhotos(
  owner: number,
  keepKey?: string,
  kind: "member" | "staff" = "member",
): Promise<void> {
  const field = kind === "staff" ? "staffOwner" : "owner";
  const result = await payloadSend(
    "DELETE",
    `/api/profile-photos?where[${field}][equals]=${owner}${keepKey ? `&where[key][not_equals]=${encodeURIComponent(keepKey)}` : ""}`,
  );
  const parsed = z
    .object({ docs: z.array(z.unknown()), errors: z.array(z.unknown()) })
    .safeParse(result);
  if (!parsed.success || parsed.data.errors.length)
    throw new Error("Failed to delete old profile photos");
}

// Every account's id and normalized names (the username's and the display name's), for the list of names nobody else
// may take.
export async function fetchUserNames(): Promise<
  { id: number; nicknameKey: string; displayNameKey?: string }[]
> {
  const names: { id: number; nicknameKey: string; displayNameKey?: string }[] =
    [];

  for (let page = 1; ; page++) {
    const data = await payloadFetch(
      `/api/users?limit=1000&page=${page}&depth=0&select[nicknameKey]=true&select[displayNameKey]=true`,
      z.object({
        docs: z.array(
          z.object({
            id: z.number(),
            nicknameKey: z.string(),
            displayNameKey: z.string().nullish(),
          }),
        ),
        hasNextPage: z.boolean(),
      }),
    );

    names.push(
      ...data.docs.map(({ id, nicknameKey, displayNameKey }) => ({
        id,
        nicknameKey,
        ...(displayNameKey ? { displayNameKey } : {}),
      })),
    );
    if (!data.hasNextPage) return names;
  }
}

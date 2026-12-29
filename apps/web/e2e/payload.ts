import crypto from "node:crypto";
import fs from "node:fs";
import { parseEnv } from "node:util";

import { E2E } from "./constants";

// The browser reaches the chat-server over loopback, which it may report in any of these forms.
const LOOPBACK_ADDRESSES = ["::1", "127.0.0.1", "::ffff:127.0.0.1"];

function adminCredentials() {
  const file = new URL("../../admin/.env", import.meta.url);
  const env =
    process.env.SEED_ADMIN_EMAIL || process.env.SEED_ADMIN_PASSWORD
      ? process.env
      : parseEnv(fs.readFileSync(file, "utf8"));

  if (!env.SEED_ADMIN_EMAIL || !env.SEED_ADMIN_PASSWORD) {
    throw new Error(
      "Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in the environment or apps/admin/.env",
    );
  }

  return { email: env.SEED_ADMIN_EMAIL, password: env.SEED_ADMIN_PASSWORD };
}

// Same hashing as apps/chat-server/src/identity.ts, using the e2e server's salt.
function hashIdentifier(ip: string) {
  return crypto
    .createHash("sha256")
    .update(`${E2E.banHashSalt}:${ip}`)
    .digest("hex");
}

// A wedged admin dev server accepts connections but never answers; fail with a message instead of hanging.
const REQUEST_TIMEOUT_MS = 30_000;

export class PayloadApi {
  private token = "";

  async login() {
    const response = await fetch(`${E2E.payloadUrl}/api/admins/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(adminCredentials()),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok)
      throw new Error(`Payload login failed: ${response.status}`);
    this.token = ((await response.json()) as { token: string }).token;
  }

  private async request(
    path: string,
    init: RequestInit = {},
    authorization = `JWT ${this.token}`,
  ) {
    const response = await fetch(`${E2E.payloadUrl}/api/${path}`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: authorization,
      },
    });

    if (!response.ok) {
      throw new Error(
        `Payload ${init.method ?? "GET"} ${path} failed: ${response.status}`,
      );
    }

    return (await response.json()) as {
      doc?: { id: number };
      docs?: { id: number }[];
    };
  }

  // Payload fills in a slow mode of 10 seconds unless it is sent explicitly; null leaves the room on the e2e
  // server's short default instead.
  async createRoom(
    name: string,
    slug: string,
    maxMembers: number,
    slowModeSeconds: number | null = null,
  ) {
    const { doc } = await this.request("public-rooms", {
      method: "POST",
      body: JSON.stringify({ name, slug, maxMembers, slowModeSeconds }),
    });
    return doc!.id;
  }

  async banLoopback() {
    return this.ban(LOOPBACK_ADDRESSES);
  }

  async ban(addresses: readonly string[]) {
    const ids: number[] = [];

    for (const ip of addresses) {
      const { doc } = await this.request("bans", {
        method: "POST",
        body: JSON.stringify({
          identifierHash: hashIdentifier(ip),
          reason: E2E.banReason,
        }),
      });
      ids.push(doc!.id);
    }

    return ids;
  }

  async remove(
    collection: "public-rooms" | "bans" | "admins" | "reports" | "users",
    id: number,
  ) {
    await this.request(`${collection}/${id}`, { method: "DELETE" });
  }

  // The accounts whose username (without case and punctuation) has `part` in it.
  async findUsers(part: string) {
    const { docs } = await this.request(
      `users?limit=100&where[nicknameKey][like]=${encodeURIComponent(part)}`,
    );

    return (docs ?? []) as unknown as {
      id: number;
      nickname: string;
      displayName?: string;
      picture?: string;
      provider: string;
      email?: string;
      avatar: string;
    }[];
  }

  async removeRunUsers(run: string) {
    if (!/^[a-z0-9]{6,16}$/i.test(run)) {
      throw new Error("Invalid E2E account run identifier");
    }
    const suffix = run.toLowerCase();
    const users = await this.findUsers(suffix);
    for (const user of users) {
      const nickname = user.nickname.toLowerCase();
      if (nickname.startsWith(E2E.nicknamePrefix) && nickname.endsWith(suffix))
        await this.remove("users", user.id);
    }
  }

  async createPasswordUser(
    username: string,
    displayName: string,
    password: string,
  ) {
    const key =
      process.env.PAYLOAD_SERVICE_API_KEY ??
      parseEnv(
        fs.readFileSync(
          new URL("../../chat-server/.env", import.meta.url),
          "utf8",
        ),
      ).PAYLOAD_SERVICE_API_KEY;
    if (!key)
      throw new Error("The E2E account fixture needs PAYLOAD_SERVICE_API_KEY");
    const { hashPassword } = await import("../../chat-server/src/passwords");
    const providerUserId = crypto.randomUUID();
    const { doc } = await this.request(
      "users",
      {
        method: "POST",
        body: JSON.stringify({
          provider: "password",
          providerUserId,
          identity: `password:${providerUserId}`,
          nickname: username,
          displayName,
          passwordHash: await hashPassword(password),
          avatar: "other",
          picture: "lorelei:abcdefghij",
        }),
      },
      `admins API-Key ${key}`,
    );
    return doc!.id;
  }

  // What the admin kept of a reported message, found by the words in it.
  async findReports(text: string) {
    const { docs } = await this.request(
      `reports?limit=10&where[text][equals]=${encodeURIComponent(text)}`,
    );

    return (docs ?? []) as unknown as {
      id: number;
      status: string;
      nickname: string;
      reporterCount: number;
      reasons: string[];
      senderHash: string;
    }[];
  }

  async createModerator(
    email: string,
    password: string,
    displayName: string,
    role: "moderator" | "super-admin" = "moderator",
  ) {
    const { doc } = await this.request("admins", {
      method: "POST",
      body: JSON.stringify({
        email,
        password,
        role,
        displayName,
      }),
    });
    return doc!.id;
  }

  // Removes anything an earlier, interrupted run left behind.
  async sweepLeftovers() {
    const rooms = await this.request(
      `public-rooms?limit=100&where[slug][like]=${E2E.slugPrefix}`,
    );
    const bans = await this.request(
      `bans?limit=100&where[reason][equals]=${E2E.banReason}`,
    );
    const moderators = await this.request(
      `admins?limit=100&where[email][like]=${E2E.moderatorEmailPrefix}`,
    );
    const reports = await this.request(
      `reports?limit=100&where[roomSlug][like]=${E2E.slugPrefix}`,
    );
    const users = await this.findUsers(E2E.nicknamePrefix);

    // Concurrent Payload deletions can exhaust the database pool with waiting transactions.
    for (const [collection, docs] of [
      ["users", users],
      ["public-rooms", rooms.docs ?? []],
      ["bans", bans.docs ?? []],
      ["reports", reports.docs ?? []],
      ["admins", moderators.docs ?? []],
    ] as const)
      for (const doc of docs) await this.remove(collection, doc.id);
  }
}

import express from "express";
import http from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemberFeaturesRouter } from "./memberFeatures.js";
import { memberGuestId } from "./identity.js";
import { signToken } from "./tokens.js";
import { log } from "./log.js";
import { memberReplySchema } from "../../../shared/memberProtocol.mjs";

const state = vi.hoisted(() => ({
  banned: vi.fn(),
  resolve: vi.fn(),
  resume: vi.fn(),
  redisGet: vi.fn(),
}));
vi.mock("./env.js", () => ({
  env: {
    PAYLOAD_URL: "http://payload.example.test",
    PAYLOAD_SERVICE_API_KEY: "test-only",
    BAN_HASH_SALT: "test-only",
  },
}));
vi.mock("./members.js", () => ({ memberIdOfTag: state.resolve }));
vi.mock("./bans.js", () => ({ isBanned: state.banned }));
vi.mock("./resume.js", () => ({ verifyResume: state.resume }));
vi.mock("./log.js", () => ({ log: { error: vi.fn() } }));
vi.mock("./redis.js", () => ({
  redis: {
    get: state.redisGet,
    zrevrange: vi.fn().mockResolvedValue([]),
  },
}));
const secret = "member-feature-test-secret";
const token = (role: "member" | "moderator" = "member") =>
  signToken({ sub: 7, name: "Member", role }, { secret, ttlMs: 60000 });
const profile = {
  id: "8",
  nickname: "Other",
  avatar: "other",
  picture: null,
  age: null,
  bio: "",
  interests: [],
  languages: [],
  cityRegion: "",
  owner: false,
  blocked: false,
  favorite: false,
  favoritable: true,
  canReopen: false,
  pendingIntroduction: null,
  contact: "none",
};
const app = () => express().use(createMemberFeaturesRouter(secret));
const httpFetch = globalThis.fetch;
let server: http.Server;
let port: number;
async function request(body: Record<string, unknown>, authentication?: string) {
  const response = await httpFetch(`http://127.0.0.1:${port}/members`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(authentication ? { Authorization: `Bearer ${authentication}` } : {}),
    },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}
beforeEach(async () => {
  state.resolve.mockReset().mockResolvedValue(8);
  state.banned.mockReset().mockResolvedValue(false);
  state.resume.mockReset().mockResolvedValue(true);
  state.redisGet.mockReset().mockResolvedValue(null);
  vi.mocked(log.error).mockClear();
  server = http.createServer(app());
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Missing test server port");
  port = address.port;
});
afterEach(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  vi.restoreAllMocks();
});

describe("member HTTP identity and privacy", () => {
  it("uses reporter-owned public receipts for selected evidence, never client text or another actor's receipt", async () => {
    const reporter = memberGuestId(7);
    const target = memberGuestId(8);
    const key = crypto.randomUUID();
    const saved: Record<string, unknown>[] = [];
    state.redisGet.mockImplementation(async (value: string) =>
      value === `chatter:report-batch:general:${reporter}:${key}`
        ? JSON.stringify({
            signature: "trusted",
            reports: [
              {
                id: "message-one",
                guestId: target,
                nickname: "Other",
                text: "Server-stored evidence",
                sentAt: new Date().toISOString(),
                ipHash: "private-sender-hash",
                count: 3,
                hidden: true,
                added: true,
                report: {
                  reason: "spam",
                  note: null,
                  reportedAt: new Date().toISOString(),
                },
              },
            ],
          })
        : null,
    );
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      if (String(url).includes("/api/person-reports?"))
        return Response.json({ docs: saved, hasNextPage: false });
      if (String(url).endsWith("/api/person-reports")) {
        saved.push({
          ...JSON.parse(String(init?.body)),
          createdAt: new Date().toISOString(),
        });
        return Response.json({ doc: { id: 1 } });
      }
      const body = JSON.parse(String(init?.body));
      if (body.command.action === "profile")
        return Response.json({ kind: "profile", profile, now: Date.now() });
      if (body.command.action === "person-reports")
        return Response.json({
          kind: "person-reports",
          reports: [],
          nextPage: false,
          now: Date.now(),
        });
      return Response.json({ kind: "ok", now: Date.now() });
    });
    const body = {
      action: "report-person",
      target,
      key,
      reason: "spam",
      messages: [
        {
          kind: "room",
          roomSlug: "general",
          key: "message-one",
          text: "Forged client text",
        },
      ],
    };
    const otherToken = signToken(
      { sub: 9, name: "Another", role: "member" },
      { secret, ttlMs: 60000 },
    );
    expect((await request(body, otherToken)).status).toBe(400);
    expect(saved).toHaveLength(0);
    expect((await request(body, token())).status).toBe(200);
    expect(saved[0]?.messages).toEqual([
      { kind: "room", roomSlug: "general", key: "message-one" },
    ]);
    expect(saved[0]).not.toHaveProperty("text");
    const result = await request(
      { action: "person-reports", page: 1 },
      token(),
    );
    expect(result.status).toBe(200);
    expect(memberReplySchema.parse(result.body)).toMatchObject({
      kind: "person-reports",
      reports: [
        {
          messages: [
            {
              kind: "room",
              roomSlug: "general",
              key: "message-one",
              text: "Server-stored evidence",
              sentAt: expect.any(String),
            },
          ],
        },
      ],
    });
    expect(JSON.stringify(result.body)).not.toContain("private-sender-hash");
  });

  it("validates all private references before reporting, and exposes only the reporter's retained selected messages", async () => {
    const target = memberGuestId(8);
    const saved: Record<string, unknown>[] = [];
    const reportedKeys: string[] = [];
    const reporterTags: string[] = [];
    const messages = [
      { key: "received-one", text: "First original", own: false },
      { key: "received-two", text: "Second original", own: false },
      { key: "own-message", text: "My own message", own: true },
    ].map((message) => ({
      ...message,
      sentAt: new Date().toISOString(),
      expiresAt: null,
      reactions: [],
    }));
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      if (String(url).includes("/api/person-reports?")) {
        const reporter = new URL(String(url)).searchParams.get(
          "where[reporter][equals]",
        );
        return Response.json({
          docs: reporter
            ? saved.filter((report) => report.reporter === reporter)
            : saved,
          hasNextPage: false,
        });
      }
      if (String(url).endsWith("/api/person-reports")) {
        saved.push({
          ...JSON.parse(String(init?.body)),
          createdAt: new Date().toISOString(),
        });
        return Response.json({ doc: { id: 1 } });
      }
      const body = JSON.parse(String(init?.body));
      const command = body.command;
      if (command.action === "profile")
        return Response.json({ kind: "profile", profile, now: Date.now() });
      if (command.action === "conversation")
        return Response.json({
          kind: "conversation",
          profile,
          messages,
          nextPage: false,
          now: Date.now(),
        });
      if (command.action === "message-reports")
        return Response.json({
          kind: "message-reports",
          now: Date.now(),
          reports:
            body.actor === 7
              ? messages
                  .filter(
                    (message) =>
                      reportedKeys.includes(message.key) &&
                      command.keys.includes(message.key),
                  )
                  .map(
                    ({
                      own: _own,
                      expiresAt: _expiresAt,
                      reactions: _reactions,
                      ...message
                    }) => ({
                      ...message,
                      reason: "harassment",
                      note: null,
                      reportedAt: new Date().toISOString(),
                    }),
                  )
              : [],
        });
      if (command.action === "report") {
        reportedKeys.push(command.key);
        reporterTags.push(body.reporterTag);
      }
      if (command.action === "person-reports")
        return Response.json({
          kind: "person-reports",
          reports: [],
          nextPage: false,
          now: Date.now(),
        });
      return Response.json({ kind: "ok", now: Date.now() });
    });
    const body = {
      action: "report-person",
      target,
      key: crypto.randomUUID(),
      reason: "harassment",
      reporterTag: `m-${"0".repeat(32)}`,
      messages: [
        {
          kind: "private",
          key: "received-one",
          page: 1,
          text: "Forged evidence",
        },
        { kind: "private", key: "own-message", page: 1 },
      ],
    };
    expect((await request(body, token())).status).toBe(409);
    expect(reportedKeys).toEqual([]);
    expect(saved).toEqual([]);
    body.messages[1].key = "received-two";
    expect((await request(body, token())).status).toBe(200);
    expect(reportedKeys).toEqual(["received-one", "received-two"]);
    expect(reporterTags).toEqual([memberGuestId(7), memberGuestId(7)]);
    expect(saved[0]?.messages).toEqual([
      { kind: "private", key: "received-one", page: 1 },
      { kind: "private", key: "received-two", page: 1 },
    ]);
    const result = await request(
      { action: "person-reports", page: 1 },
      token(),
    );
    expect(result.status).toBe(200);
    expect(memberReplySchema.parse(result.body)).toMatchObject({
      kind: "person-reports",
      reports: [
        { messages: [{ text: "First original" }, { text: "Second original" }] },
      ],
    });
    const otherToken = signToken(
      { sub: 9, name: "Another", role: "member" },
      { secret, ttlMs: 60000 },
    );
    const other = await request(
      { action: "person-reports", page: 1 },
      otherToken,
    );
    expect(other.status).toBe(200);
    expect(memberReplySchema.parse(other.body)).toMatchObject({
      kind: "person-reports",
      reports: [],
    });
  });
  it("allows a staff resume identity only for general reports", async () => {
    const response = await httpFetch(`http://127.0.0.1:${port}/members`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Guest mod-${"a".repeat(32)}.resume-secret`,
      },
      body: JSON.stringify({ action: "profile", target: "self" }),
    });
    expect(response.status).toBe(403);
    expect(state.resume).toHaveBeenCalledOnce();
  });
  it("records a person report without messages and blocks the verified member", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (url, init) => {
        if (String(url).includes("/api/person-reports?"))
          return Response.json({ docs: [] });
        if (String(url).endsWith("/api/person-reports"))
          return Response.json({ doc: { id: 1 } });
        const body = JSON.parse(String(init?.body));
        if (body.command.action === "profile")
          return Response.json({ kind: "profile", profile, now: Date.now() });
        return Response.json({ kind: "ok", now: Date.now() });
      });
    const target = memberGuestId(8);
    const key = crypto.randomUUID();
    const result = await request(
      {
        action: "report-person",
        target,
        key,
        reason: "harassment",
        note: "Details",
      },
      token(),
    );
    expect(result.status).toBe(200);
    const reportCall = fetch.mock.calls.find(([url]) =>
      String(url).endsWith("/api/person-reports"),
    );
    const report = JSON.parse(String(reportCall?.[1]?.body));
    expect(report).toMatchObject({
      key: `${memberGuestId(7)}:${key}`,
      reporter: memberGuestId(7),
      target,
      targetMember: 8,
      nickname: "Other",
      reason: "harassment",
      note: "Details",
    });
    expect(report).not.toHaveProperty("text");
    expect(report).not.toHaveProperty("expiresAt");
    expect(
      fetch.mock.calls.some(([, init]) => {
        if (!init?.body) return false;
        const body = JSON.parse(String(init.body));
        return (
          body.actor === 7 &&
          body.command?.action === "report-person" &&
          body.command.target === 8
        );
      }),
    ).toBe(true);
  });
  it("refuses self and unknown guest reports and does not report success when storage fails", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (url, init) => {
        if (String(url).includes("/api/person-reports?"))
          return Response.json({ docs: [] });
        if (String(url).endsWith("/api/person-reports"))
          return Response.json({}, { status: 503 });
        const body = JSON.parse(String(init?.body));
        if (body.command.action === "profile")
          return Response.json({ kind: "profile", profile, now: Date.now() });
        throw new Error("Unexpected block");
      });
    const key = crypto.randomUUID();
    expect(
      (
        await request(
          {
            action: "report-person",
            target: memberGuestId(7),
            key,
            reason: "spam",
          },
          token(),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await request(
          {
            action: "report-person",
            target: "22222222-2222-2222-2222-222222222222",
            key,
            reason: "spam",
          },
          token(),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await request(
          {
            action: "report-person",
            target: memberGuestId(8),
            key,
            reason: "spam",
          },
          token(),
        )
      ).status,
    ).toBe(503);
    expect(
      fetch.mock.calls.filter(([url]) =>
        String(url).endsWith("/api/member-actions"),
      ),
    ).toHaveLength(1);
  });
  it("rejects anonymous, staff peer and numeric profile targets", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    expect((await request({ action: "profile", target: "self" })).status).toBe(
      401,
    );
    expect(
      (
        await request(
          { action: "profile", target: memberGuestId(8) },
          token("moderator"),
        )
      ).status,
    ).toBe(403);
    expect(
      (await request({ action: "profile", target: 8 }, token())).status,
    ).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("derives the actor from authentication and returns only opaque profile IDs", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        kind: "profile",
        profile: { ...profile, username: "private-login" },
        now: Date.now(),
      }),
    );
    const response = await request(
      { action: "profile", target: memberGuestId(8), actor: 999 },
      token(),
    );
    expect(response.status).toBe(200);
    const reply = memberReplySchema.parse(response.body);
    if (reply.kind !== "profile")
      throw new Error("Expected a profile response");
    expect(reply.profile.id).toBe(memberGuestId(8));
    expect(response.body).not.toHaveProperty("profile.username");
    const body = fetch.mock.calls[0]?.[1]?.body;
    if (typeof body !== "string") throw new Error("Missing service command");
    expect(JSON.parse(body)).toMatchObject({
      actor: 7,
      command: { action: "profile", target: 8 },
    });
  });
  it("rejects retired follow commands before contacting storage", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    for (const command of [
      { action: "follow", target: memberGuestId(8) },
      { action: "unfollow", target: memberGuestId(8) },
      { action: "list", direction: "followers", page: 1 },
      { action: "list", direction: "following", page: 1 },
    ]) {
      expect((await request(command, token())).status).toBe(400);
    }
    expect(fetch).not.toHaveBeenCalled();
  });
  it("returns blocked people only for the authenticated actor and maps their IDs", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        kind: "blocked",
        people: [
          {
            profile: { ...profile, blocked: true },
            report: {
              reason: "spam",
              note: "Unwanted.",
              reportedAt: new Date().toISOString(),
            },
          },
        ],
        nextPage: false,
        now: Date.now(),
      }),
    );
    const result = await request(
      { action: "blocked", page: 1, actor: 999 },
      token(),
    );
    expect(result.status).toBe(200);
    expect(memberReplySchema.parse(result.body)).toMatchObject({
      people: [
        {
          profile: { id: memberGuestId(8) },
          report: { reason: "spam", note: "Unwanted." },
        },
      ],
    });
    const body = fetch.mock.calls[0]?.[1]?.body;
    expect(typeof body).toBe("string");
    expect(JSON.parse(String(body))).toEqual({
      actor: 7,
      command: { action: "blocked", page: 1 },
    });
  });
  it("protects favorite lists and maps member IDs", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        kind: "favorites",
        people: [profile],
        nextPage: false,
        now: Date.now(),
      }),
    );
    expect((await request({ action: "favorites", page: 1 })).status).toBe(401);
    const result = await request(
      { action: "favorites", page: 1, actor: 999 },
      token(),
    );
    expect(result.status).toBe(200);
    expect(memberReplySchema.parse(result.body)).toMatchObject({
      people: [{ id: memberGuestId(8) }],
    });
    const body = fetch.mock.calls[0]?.[1]?.body;
    expect(JSON.parse(String(body))).toEqual({
      actor: 7,
      command: { action: "favorites", page: 1 },
    });
  });
  it("forwards an emoji reaction for the authenticated member and refuses anything else", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (url) =>
        String(url).includes("/api/person-reports?")
          ? Response.json({ docs: [] })
          : Response.json({ kind: "ok", now: Date.now() }),
      );
    const key = "received-message";
    for (const emoji of ["not an emoji", "😀😀", ""]) {
      const refused = await request(
        { action: "react", target: memberGuestId(8), key, emoji },
        token(),
      );
      expect(refused).toEqual({
        status: 400,
        body: { error: "invalid_member_request" },
      });
    }
    expect(fetch).not.toHaveBeenCalled();
    const accepted = await request(
      { action: "react", target: memberGuestId(8), key, emoji: "👍", actor: 9 },
      token(),
    );
    expect(accepted.status).toBe(200);
    const forwarded = fetch.mock.calls.find(([url]) =>
      String(url).endsWith("/api/member-actions"),
    );
    expect(JSON.parse(String(forwarded?.[1]?.body))).toEqual({
      actor: 7,
      command: { action: "react", target: 8, key, emoji: "👍" },
    });
  });
  it("rejects banned sending and surfaces invalid upstream responses", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        kind: "profile",
        profile: { id: "broken" },
        now: Date.now(),
      }),
    );
    state.banned.mockResolvedValue(true);
    const denied = await request(
      {
        action: "introduction",
        target: memberGuestId(8),
        text: "A personal introduction.",
      },
      token(),
    );
    expect(denied.status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
    const failed = await request(
      { action: "profile", target: "self" },
      token(),
    );
    expect(failed.status).toBe(503);
    expect(failed.body).toEqual({ error: "unavailable" });
    expect(log.error).toHaveBeenCalled();
  });
});

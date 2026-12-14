import express from "express";
import http from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  resume: vi.fn(),
  resolve: vi.fn(),
  save: vi.fn(),
  list: vi.fn(),
  has: vi.fn(),
  remove: vi.fn(),
  block: vi.fn(),
}));
vi.mock("./env.js", () => ({
  env: {
    PAYLOAD_URL: "http://payload.example.test",
    PAYLOAD_SERVICE_API_KEY: "test-only",
    BAN_HASH_SALT: "test-only",
  },
}));
vi.mock("./resume.js", () => ({ verifyResume: mocks.resume }));
vi.mock("./members.js", () => ({ memberIdOfTag: mocks.resolve }));
vi.mock("./payloadClient.js", () => ({
  savePersonReport: mocks.save,
  fetchPersonReports: mocks.list,
  hasPersonReport: mocks.has,
  deletePersonReports: mocks.remove,
}));
vi.mock("./bans.js", () => ({ isBanned: vi.fn() }));
vi.mock("./redis.js", () => ({
  redis: { get: vi.fn().mockResolvedValue(null) },
}));
vi.mock("./log.js", () => ({ log: { error: vi.fn() } }));
vi.mock("./guestContacts.js", () => ({
  ContactError: class ContactError extends Error {
    constructor(
      message: string,
      readonly status: number,
    ) {
      super(message);
    }
  },
  guestContactAction: mocks.block,
  mergeBlocked: vi.fn(),
  mergeInbox: vi.fn(),
}));

import { createMemberFeaturesRouter } from "./memberFeatures.js";
import { memberGuestId } from "./identity.js";
import { signToken } from "./tokens.js";

const staff = `mod-${"a".repeat(32)}`;
const guest = "11111111-1111-1111-1111-111111111111";
const target = memberGuestId(8);
const realFetch = globalThis.fetch;
let server: http.Server;
let port: number;
beforeEach(async () => {
  mocks.resume.mockReset().mockResolvedValue(true);
  mocks.resolve.mockReset().mockResolvedValue(8);
  mocks.save.mockReset().mockResolvedValue(undefined);
  mocks.list.mockReset().mockResolvedValue({ reports: [], nextPage: false });
  mocks.has.mockReset().mockResolvedValue(false);
  mocks.remove.mockReset().mockResolvedValue(undefined);
  mocks.block.mockReset().mockImplementation(async (_actor, command) =>
    command.action === "person-reports"
      ? {
          kind: "person-reports",
          reports: [],
          nextPage: false,
          now: Date.now(),
        }
      : { kind: "ok", now: Date.now() },
  );
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
    const { command } = JSON.parse(String(init?.body));
    if (command.action === "person-reports")
      return Response.json({
        kind: "person-reports",
        reports: [],
        nextPage: false,
        now: Date.now(),
      });
    return Response.json({
      kind: "profile",
      profile: {
        id: "8",
        nickname: "Ada",
        avatar: null,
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
      },
      now: Date.now(),
    });
  });
  server = http.createServer(
    express().use(createMemberFeaturesRouter("test-secret")),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Missing test port");
  port = address.port;
});
afterEach(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  vi.restoreAllMocks();
});

describe("guest and staff person reports", () => {
  it("derives the reporter from the signed-in member rather than request data", async () => {
    const token = signToken(
      { sub: 9, name: "Member", role: "member" },
      { secret: "test-secret", ttlMs: 60000 },
    );
    const response = await realFetch(`http://127.0.0.1:${port}/members`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        action: "person-reports",
        page: 1,
        reporter: guest,
      }),
    });
    expect(response.status).toBe(200);
    expect(mocks.list).toHaveBeenCalledWith(memberGuestId(9), 1);
  });
  it.each([
    ["guest", guest],
    ["staff", staff],
  ])(
    "loads only the authenticated %s reporter's reports",
    async (_kind, actor) => {
      const response = await realFetch(`http://127.0.0.1:${port}/members`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Guest ${actor}.secret`,
        },
        body: JSON.stringify({
          action: "person-reports",
          page: 2,
          reporter: "someone-else",
        }),
      });
      expect(response.status).toBe(200);
      expect(mocks.list).toHaveBeenCalledWith(actor, 2);
      expect(await response.json()).toMatchObject({
        kind: "person-reports",
        reports: [],
        nextPage: false,
      });
    },
  );
  it.each([
    ["guest", guest],
    ["staff", staff],
  ])(
    "uses the verified %s identity and blocks the target",
    async (_kind, actor) => {
      const key = crypto.randomUUID();
      const response = await realFetch(`http://127.0.0.1:${port}/members`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Guest ${actor}.secret`,
        },
        body: JSON.stringify({
          action: "report-person",
          target,
          key,
          reason: "spam",
        }),
      });
      expect(response.status).toBe(200);
      expect(mocks.save).toHaveBeenCalledWith(
        expect.objectContaining({
          key: `${actor}:${key}`,
          reporter: actor,
          target,
          targetMember: 8,
        }),
      );
      expect(mocks.block).toHaveBeenCalledWith(
        actor,
        { action: "report-person", target, key, reason: "spam" },
        expect.anything(),
      );
    },
  );
  it("reports failure when blocking fails and retries with the same report key", async () => {
    mocks.block.mockRejectedValueOnce(new Error("storage unavailable"));
    const key = crypto.randomUUID();
    const send = () =>
      realFetch(`http://127.0.0.1:${port}/members`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Guest ${guest}.secret`,
        },
        body: JSON.stringify({
          action: "report-person",
          target,
          key,
          reason: "spam",
        }),
      });
    expect((await send()).status).toBe(503);
    expect((await send()).status).toBe(200);
    expect(mocks.save).toHaveBeenCalledTimes(2);
    expect(mocks.save.mock.calls[0][0].key).toBe(
      mocks.save.mock.calls[1][0].key,
    );
  });

  it("prevents unblocking and messaging while a person report exists", async () => {
    mocks.has.mockResolvedValue(true);
    for (const action of ["unblock", "send"] as const) {
      const response = await realFetch(`http://127.0.0.1:${port}/members`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Guest ${guest}.secret`,
        },
        body: JSON.stringify({
          action,
          target,
          ...(action === "send"
            ? { text: "hello", key: crypto.randomUUID() }
            : {}),
        }),
      });
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ error: "person_report_active" });
    }
    expect(mocks.block).not.toHaveBeenCalled();
  });

  it("prevents messages to someone who reported the sender", async () => {
    mocks.has.mockImplementation(
      async (reporter, reported) => reporter === target && reported === guest,
    );
    const response = await realFetch(`http://127.0.0.1:${port}/members`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Guest ${guest}.secret`,
      },
      body: JSON.stringify({
        action: "send",
        target,
        text: "hello",
        key: crypto.randomUUID(),
      }),
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "member_contact_unavailable",
    });
    expect(mocks.block).not.toHaveBeenCalled();
  });

  it.each([
    ["guest", guest],
    ["staff", staff],
  ])(
    "withdraws only the authenticated %s reporter's reports and unblocks",
    async (_kind, actor) => {
      const response = await realFetch(`http://127.0.0.1:${port}/members`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Guest ${actor}.secret`,
        },
        body: JSON.stringify({
          action: "withdraw-person-report",
          target,
          reporter: "someone-else",
        }),
      });
      expect(response.status).toBe(200);
      expect(mocks.remove).toHaveBeenCalledWith(actor, target);
      expect(mocks.block).toHaveBeenCalledWith(
        actor,
        { action: "withdraw-person-report", target },
        expect.anything(),
      );
    },
  );

  it("does not unblock if deleting reports fails", async () => {
    mocks.remove.mockRejectedValue(new Error("storage unavailable"));
    const response = await realFetch(`http://127.0.0.1:${port}/members`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Guest ${guest}.secret`,
      },
      body: JSON.stringify({ action: "withdraw-person-report", target }),
    });
    expect(response.status).toBe(503);
    expect(mocks.block).not.toHaveBeenCalled();
  });
});

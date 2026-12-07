import express from "express";
import http from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  resume: vi.fn(),
  resolve: vi.fn(),
  save: vi.fn(),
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
vi.mock("./payloadClient.js", () => ({ savePersonReport: mocks.save }));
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
  mocks.block.mockReset().mockResolvedValue({ kind: "ok", now: Date.now() });
  vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
    Response.json({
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
    }),
  );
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
        { action: "block", target },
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
});

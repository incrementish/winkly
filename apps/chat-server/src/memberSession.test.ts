import { expect, it, vi } from "vitest";

vi.mock("./env.js", () => ({ env: { TEST_ACCESS_TOKEN_TTL_MS: 30_000 } }));

import { memberSession } from "./memberSession.js";
import { verifyToken } from "./tokens.js";
import type { UserRecord } from "./payloadClient.js";

it("issues a member token that expires after the configured test lifetime", () => {
  const now = 1_800_000_000_000;
  vi.spyOn(Date, "now").mockReturnValue(now);
  try {
    const user: UserRecord = {
      id: 1,
      nickname: "member",
      nicknameKey: "member",
      displayName: "Member",
      displayNameKey: "member",
      provider: "password",
      providerUserId: "member",
      avatar: "other",
      picture: undefined,
      age: undefined,
      birthDate: undefined,
    };
    const secret = "a-secret-that-is-long-enough-for-tests";
    const session = memberSession(user, secret);
    expect(session.expiresAt).toBe(now + 30_000);
    expect(
      verifyToken(session.token, { secret, now: now + 29_999 }),
    ).toBeDefined();
    expect(
      verifyToken(session.token, { secret, now: now + 30_000 }),
    ).toBeUndefined();
  } finally {
    vi.restoreAllMocks();
  }
});

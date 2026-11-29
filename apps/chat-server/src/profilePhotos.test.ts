import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import {
  ListObjectsV2Command,
  PutObjectCommand,
  DeleteObjectCommand,
  type ListObjectsV2CommandOutput,
} from "@aws-sdk/client-s3";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PROFILE_PHOTO_BUDGET_BYTES } from "../../../shared/profilePhotos.mjs";
import { profilePhotoStorage } from "../../../shared/profilePhotoStorage.mjs";

const settings = vi.hoisted(() => ({
  PROFILE_PHOTOS_R2_ENDPOINT: "https://test.example",
  PROFILE_PHOTOS_R2_BUCKET: "test-photos",
  PROFILE_PHOTOS_R2_ACCESS_KEY_ID: "test-key",
  PROFILE_PHOTOS_R2_SECRET_ACCESS_KEY: "test-secret",
}));
const send = vi.hoisted(() =>
  vi.fn<
    (
      command: ListObjectsV2Command | PutObjectCommand | DeleteObjectCommand,
    ) => Promise<Partial<ListObjectsV2CommandOutput>>
  >(),
);
vi.mock("@aws-sdk/client-s3", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@aws-sdk/client-s3")>()),
  S3Client: class {
    send = send;
  },
}));
vi.mock("./env.js", () => ({ env: settings }));
vi.mock("./log.js", () => ({ log: { error: vi.fn() } }));
vi.mock("./payloadClient.js", () => ({
  fetchUser: vi.fn(),
  createProfilePhoto: vi.fn(),
  fetchProfilePhoto: vi.fn(),
  deleteOtherProfilePhotos: vi.fn(),
}));
import {
  createProfilePhoto,
  deleteOtherProfilePhotos,
  fetchProfilePhoto,
  fetchUser,
} from "./payloadClient.js";
import {
  assertPhotoBudget,
  createProfilePhotosRouter,
  prepareProfilePhoto,
} from "./profilePhotos.js";

const store = profilePhotoStorage(settings)!;
const user = {
  id: 1,
  provider: "password",
  providerUserId: "1",
  nickname: "alice",
  nicknameKey: "alice",
  displayName: "Alice",
  displayNameKey: "alice",
  picture: "lorelei:abc12345",
  avatar: "other" as const,
  age: undefined,
  birthDate: undefined,
};
const servers: http.Server[] = [];
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchUser).mockResolvedValue(user);
  vi.mocked(deleteOtherProfilePhotos).mockResolvedValue(undefined);
  vi.mocked(createProfilePhoto).mockResolvedValue(undefined);
});
afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
          server.closeAllConnections();
        }),
    ),
  );
});

const image = () =>
  sharp({
    create: { width: 640, height: 400, channels: 3, background: "#336699" },
  })
    .png()
    .toBuffer();

async function serve(
  memberOf: Parameters<typeof createProfilePhotosRouter>[0] = async () => user,
) {
  const app = express();
  app.use(createProfilePhotosRouter(memberOf));
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  servers.push(server);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function upload(input: Buffer) {
  return fetch(`${await serve()}/me/photo`, {
    method: "POST",
    headers: { "Content-Type": "image/png" },
    body: new Uint8Array(input),
  });
}

describe("profile photo processing", () => {
  it("re-encodes a rectangular image as exactly 300x300 WebP without metadata", async () => {
    const input = await sharp(await image())
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    const output = await prepareProfilePhoto(input);
    const metadata = await sharp(output).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: 300, height: 300 });
    expect(metadata.exif).toBeUndefined();
    expect(metadata.orientation).toBeUndefined();
  });
  it.each([
    Buffer.from("<svg></svg>"),
    Buffer.from("not an image"),
    Buffer.alloc(1_000_001),
  ])("rejects unsupported, corrupt or oversized images", async (input) => {
    await expect(prepareProfilePhoto(input)).rejects.toMatchObject({
      code: "invalid_image",
    });
  });
});

describe("5 GB photo budget", () => {
  it("allows the exact boundary and refuses even one byte above it", async () => {
    send.mockResolvedValue({
      Contents: [{ Size: PROFILE_PHOTO_BUDGET_BYTES - 100 }],
    });
    await expect(assertPhotoBudget(store, 100)).resolves.toBeUndefined();
    await expect(assertPhotoBudget(store, 101)).rejects.toMatchObject({
      code: "photo_storage_full",
    });
  });
  it("counts every page, including objects left by a previously failed upload", async () => {
    send.mockResolvedValueOnce({
      Contents: [{ Size: PROFILE_PHOTO_BUDGET_BYTES - 200 }],
      IsTruncated: true,
      NextContinuationToken: "page2",
    });
    send.mockResolvedValueOnce({ Contents: [{ Size: 150 }] });
    await expect(assertPhotoBudget(store, 100)).rejects.toMatchObject({
      code: "photo_storage_full",
    });
    const command = send.mock.calls[1][0];
    expect(command).toBeInstanceOf(ListObjectsV2Command);
    expect(command.input).toMatchObject({ ContinuationToken: "page2" });
  });
  it("fails closed on unreadable storage accounting", async () => {
    send.mockResolvedValue({ Contents: [{}] });
    await expect(assertPhotoBudget(store, 100)).rejects.toThrow(
      "invalid photo object size",
    );
    send.mockResolvedValue({ IsTruncated: true });
    await expect(assertPhotoBudget(store, 100)).rejects.toThrow(
      "invalid photo listing cursor",
    );
  });
});

describe("profile photo upload", () => {
  it("requires member authentication before reading an image or touching storage", async () => {
    const origin = await serve(async (_req, res) => {
      res.status(401).json({ error: "invalid_token" });
      return undefined;
    });
    const response = await fetch(`${origin}/me/photo`, {
      method: "POST",
      headers: { "Content-Type": "image/png" },
      body: "not an image",
    });
    expect(response.status).toBe(401);
    expect(send).not.toHaveBeenCalled();
    expect(createProfilePhoto).not.toHaveBeenCalled();
  });
  it("stores only processed bytes and ties the photo to the authenticated owner", async () => {
    send.mockResolvedValue({});
    const response = await upload(await image());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      picture: expect.stringMatching(/^photo:[a-f0-9]{32}\.webp$/),
    });
    const put = send.mock.calls
      .map(([command]) => command)
      .find((command) => command instanceof PutObjectCommand);
    expect(put).toBeDefined();
    if (!(put instanceof PutObjectCommand) || !Buffer.isBuffer(put.input.Body))
      throw new Error("Missing photo upload");
    expect(await sharp(put.input.Body).metadata()).toMatchObject({
      width: 300,
      height: 300,
      format: "webp",
    });
    expect(createProfilePhoto).toHaveBeenCalledWith({
      key: put.input.Key,
      owner: 1,
      bytes: put.input.Body.length,
    });
  });

  describe("public photo reads", () => {
    it("does not read R2 for deleted metadata or a deleted owner", async () => {
      const origin = await serve();
      const key = `${"a".repeat(32)}.webp`;
      expect((await fetch(`${origin}/profile-photos/${key}`)).status).toBe(404);
      vi.mocked(fetchProfilePhoto).mockResolvedValue({
        id: 1,
        key,
        owner: 1,
        bytes: 100,
      });
      vi.mocked(fetchUser).mockResolvedValue(undefined);
      expect((await fetch(`${origin}/profile-photos/${key}`)).status).toBe(404);
      expect(send).not.toHaveBeenCalled();
    });
  });
  it("does not write an object or metadata when storage is full", async () => {
    send.mockResolvedValue({
      Contents: [{ Size: PROFILE_PHOTO_BUDGET_BYTES }],
    });
    const response = await upload(await image());
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "photo_storage_full" });
    expect(
      send.mock.calls.some(([command]) => command instanceof PutObjectCommand),
    ).toBe(false);
    expect(createProfilePhoto).not.toHaveBeenCalled();
  });
  it("removes the R2 object if metadata cannot be saved", async () => {
    send.mockResolvedValue({});
    vi.mocked(createProfilePhoto).mockRejectedValue(
      new Error("Payload is unavailable"),
    );
    expect((await upload(await image())).status).toBe(503);
    expect(
      send.mock.calls.some(
        ([command]) => command instanceof DeleteObjectCommand,
      ),
    ).toBe(true);
  });
});

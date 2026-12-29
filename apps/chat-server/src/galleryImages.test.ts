import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memberCommandSchema } from "../../../shared/memberProtocol.mjs";

const send = vi.hoisted(() => vi.fn<(command: object) => Promise<object>>());
vi.mock("@aws-sdk/client-s3", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@aws-sdk/client-s3")>()),
  S3Client: class {
    send = send;
  },
}));
vi.mock("./env.js", () => ({
  env: {
    PROFILE_PHOTOS_R2_ENDPOINT: "https://test.example",
    PROFILE_PHOTOS_R2_BUCKET: "test-photos",
    PROFILE_PHOTOS_R2_ACCESS_KEY_ID: "test-key",
    PROFILE_PHOTOS_R2_SECRET_ACCESS_KEY: "test-secret",
  },
}));
vi.mock("./log.js", () => ({ log: { error: vi.fn() } }));
vi.mock("./payloadClient.js", () => ({}));
import {
  createGalleryImagesRouter,
  InvalidGalleryImage,
  linkGallery,
  storeGalleryImages,
} from "./galleryImages.js";

const id = `r2:${"a".repeat(32)}`;
const linkFor = (stored: string) => {
  const reply = linkGallery({
    kind: "gallery",
    revision: null,
    images: [stored],
    now: 0,
  });
  if (reply.kind !== "gallery") throw new Error("Not a gallery");
  return reply.images[0]!;
};
const dataUrl = async () =>
  `data:image/webp;base64,${(
    await sharp({
      create: { width: 500, height: 400, channels: 3, background: "#336699" },
    })
      .webp()
      .toBuffer()
  ).toString("base64")}`;

let server: http.Server | undefined;
beforeEach(() => {
  send.mockReset();
  send.mockResolvedValue({});
});
afterEach(() => {
  vi.useRealTimers();
  server?.closeAllConnections();
  server?.close();
  server = undefined;
});

describe("storing gallery images", () => {
  it("keeps only an id, with the image and a thumbnail in storage", async () => {
    const result = await storeGalleryImages([await dataUrl()], async () => []);

    expect(result.images).toEqual([expect.stringMatching(/^r2:[a-f0-9]{32}$/)]);
    expect(result.added).toEqual(result.images);
    const keys = send.mock.calls.flatMap(([command]) =>
      command instanceof PutObjectCommand ? [command.input.Key] : [],
    );
    const name = result.images[0]!.slice(3);
    expect(keys).toEqual([
      `gallery/${name}.webp`,
      `gallery/${name}.thumb.webp`,
    ]);
  });

  it("keeps an image sent back by its link, only for the gallery that has it", async () => {
    const link = `https://api.example${linkFor(id)}`;
    expect(
      memberCommandSchema.safeParse({
        action: "save-gallery",
        revision: null,
        images: [link],
      }).success,
    ).toBe(true);

    await expect(storeGalleryImages([link], async () => [id])).resolves.toEqual(
      { images: [id], added: [] },
    );
    await expect(
      storeGalleryImages([link], async () => []),
    ).rejects.toBeInstanceOf(InvalidGalleryImage);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("gallery links", () => {
  async function get(path: string) {
    const app = express();
    app.use(createGalleryImagesRouter());
    server?.close();
    server = http.createServer(app);
    await new Promise<void>((resolve) =>
      server!.listen(0, "127.0.0.1", resolve),
    );
    const { port } = server.address() as AddressInfo;
    return fetch(`http://127.0.0.1:${port}${path}`);
  }

  it("serves a signed link and refuses a changed or expired one", async () => {
    send.mockResolvedValue({
      Body: { transformToByteArray: async () => new Uint8Array([1, 2, 3]) },
    });
    const link = linkFor(id);

    const response = await get(`${link}&size=thumbnail`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toMatch(/^private, max-age=/);
    expect((send.mock.calls[0]![0] as GetObjectCommand).input.Key).toBe(
      `gallery/${"a".repeat(32)}.thumb.webp`,
    );

    expect((await get(link.replace("aaaa", "bbbb"))).status).toBe(404);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 3 * 3600_000);
    expect((await get(link)).status).toBe(404);
    expect(send).toHaveBeenCalledTimes(1);
  });
});

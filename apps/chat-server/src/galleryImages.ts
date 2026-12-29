import crypto from "node:crypto";
import express from "express";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import type { MemberReply } from "../../../shared/memberProtocol.mjs";
import {
  galleryObjectKey,
  GALLERY_ID_PATTERN,
} from "../../../shared/profilePhotos.mjs";
import {
  deleteGalleryImages,
  profilePhotoStorage,
} from "../../../shared/profilePhotoStorage.mjs";
import { env } from "./env.js";
import { log } from "./log.js";
import { assertPhotoBudget } from "./profilePhotos.js";

const storage = profilePhotoStorage(env);
const DATA_PREFIX = "data:image/webp;base64,";
const LINK_PATH = /\/gallery-images\/([a-f0-9]{32})\.webp(?:\?|$)/;
const HOUR = 3600;
const THUMBNAIL_SIZE = 240;

const signature = (name: string, expires: number) =>
  crypto
    .createHmac("sha256", env.PROFILE_PHOTOS_R2_SECRET_ACCESS_KEY ?? "")
    .update(`gallery-link:${name}:${expires}`)
    .digest("base64url");

// Expires on the hour, one to two hours ahead, so the link stays the same long enough for a browser to cache it.
function link(id: string): string {
  const name = id.slice(3);
  const expires = (Math.floor(Date.now() / 1000 / HOUR) + 2) * HOUR;
  return `/gallery-images/${name}.webp?expires=${expires}&signature=${signature(name, expires)}`;
}

// Stored ids become short-lived links. Images still held in the database itself are passed on as they are.
export function linkGallery(reply: MemberReply): MemberReply {
  if (reply.kind !== "gallery") return reply;
  return {
    ...reply,
    images: reply.images.flatMap((image) => {
      if (!GALLERY_ID_PATTERN.test(image)) return [image];
      return storage ? [link(image)] : [];
    }),
  };
}

async function checkImage(data: string): Promise<Buffer> {
  const processor = sharp(Buffer.from(data, "base64"), {
    limitInputPixels: 250000,
    failOn: "error",
  });
  const metadata = await processor.metadata();
  if (
    metadata.format !== "webp" ||
    !metadata.width ||
    !metadata.height ||
    metadata.width > 500 ||
    metadata.height > 500 ||
    (metadata.pages ?? 1) !== 1
  )
    throw new Error("invalid_image");
  return processor.webp().toBuffer();
}

async function upload(image: Buffer): Promise<string> {
  if (!storage) throw new Error("Photo storage is not configured");
  const thumbnail = await sharp(image)
    .resize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, {
      fit: "outside",
      withoutEnlargement: true,
    })
    .webp({ quality: 80 })
    .toBuffer();
  await assertPhotoBudget(storage, image.length + thumbnail.length);
  const id = `r2:${crypto.randomBytes(16).toString("hex")}`;
  try {
    for (const [body, small] of [
      [image, false],
      [thumbnail, true],
    ] as const)
      await storage.client.send(
        new PutObjectCommand({
          Bucket: storage.bucket,
          Key: galleryObjectKey(id, small),
          Body: body,
          ContentType: "image/webp",
        }),
      );
  } catch (error) {
    await discardGalleryImages([id]);
    throw error;
  }
  return id;
}

export async function discardGalleryImages(ids: string[]): Promise<void> {
  if (!storage || !ids.length) return;
  try {
    await deleteGalleryImages(storage, ids);
  } catch (error) {
    log.error("Failed to remove unused gallery images from R2", error);
  }
}

export class InvalidGalleryImage extends Error {}

// Turns what the browser sent into what the database keeps. An existing image is only accepted from the gallery it
// is already in, so nobody can add somebody else's by its link.
export async function storeGalleryImages(
  images: string[],
  currentImages: () => Promise<string[]>,
): Promise<{ images: string[]; added: string[] }> {
  let prepared: (Buffer | string)[];
  const owned = images.some((image) => !image.startsWith(DATA_PREFIX))
    ? await currentImages()
    : [];
  try {
    prepared = await Promise.all(
      images.map(async (image) => {
        if (image.startsWith(DATA_PREFIX))
          return checkImage(image.slice(DATA_PREFIX.length));
        const name = LINK_PATH.exec(image)?.[1];
        const id = name ? `r2:${name}` : image;
        if (!owned.includes(id)) throw new Error("invalid_image");
        return id;
      }),
    );
  } catch {
    throw new InvalidGalleryImage();
  }
  const added: string[] = [];
  const stored: string[] = [];
  try {
    for (const image of prepared) {
      if (typeof image === "string") stored.push(image);
      else if (storage) {
        const id = await upload(image);
        added.push(id);
        stored.push(id);
      } else {
        const encoded = `${DATA_PREFIX}${image.toString("base64")}`;
        if (encoded.length > 700000) throw new InvalidGalleryImage();
        stored.push(encoded);
      }
    }
  } catch (error) {
    await discardGalleryImages(added);
    throw error;
  }
  return { images: stored, added };
}

export function createGalleryImagesRouter() {
  const router = express.Router();
  router.get("/gallery-images/:file", async (req, res) => {
    const name = /^([a-f0-9]{32})\.webp$/.exec(req.params.file)?.[1];
    const expires = Number(req.query.expires);
    const given = Buffer.from(String(req.query.signature));
    const expected =
      name && Number.isSafeInteger(expires)
        ? Buffer.from(signature(name, expires))
        : undefined;
    const remaining = expires - Math.floor(Date.now() / 1000);
    if (
      !storage ||
      !name ||
      !expected ||
      given.length !== expected.length ||
      !crypto.timingSafeEqual(given, expected) ||
      remaining <= 0
    )
      return void res.status(404).json({ error: "not_available" });
    try {
      const object = await storage.client.send(
        new GetObjectCommand({
          Bucket: storage.bucket,
          Key: galleryObjectKey(`r2:${name}`, req.query.size === "thumbnail"),
        }),
      );
      if (!object.Body) throw new Error("R2 returned an empty gallery image");
      const bytes = await object.Body.transformToByteArray();
      res
        .set("Cross-Origin-Resource-Policy", "cross-origin")
        .set("Cache-Control", `private, max-age=${remaining}, immutable`)
        .type("image/webp")
        .send(Buffer.from(bytes));
    } catch (error) {
      if (error instanceof Error && error.name === "NoSuchKey")
        return void res.status(404).json({ error: "not_available" });
      log.error("Failed to read a gallery image", error);
      res.status(503).json({ error: "unavailable" });
    }
  });
  return router;
}

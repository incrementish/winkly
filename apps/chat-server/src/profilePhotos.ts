import crypto from "node:crypto";
import express from "express";
import { rateLimit } from "express-rate-limit";
import {
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import sharp from "sharp";
import {
  PROFILE_PHOTO_BUDGET_BYTES,
  PROFILE_PHOTO_KEY_PATTERN,
  PROFILE_PHOTO_MAX_UPLOAD_BYTES,
  PROFILE_PHOTO_SIZE,
  PROFILE_PHOTO_VARIANT_SIZES,
  profilePhotoKey,
} from "../../../shared/profilePhotos.mjs";
import {
  deleteProfilePhotoObject,
  profilePhotoStorage,
  type ProfilePhotoStorage,
} from "../../../shared/profilePhotoStorage.mjs";
import {
  isLocalSamplePhoto,
  readLocalSamplePhoto,
} from "../../../shared/localSamplePhotos.mjs";
import { env } from "./env.js";
import { log } from "./log.js";
import { withMemberNamesLock } from "./memberNamesLock.js";
import { withProfileLock } from "./profileLock.js";
import {
  createProfilePhoto,
  deleteOtherProfilePhotos,
  fetchProfilePhoto,
  fetchStaffAccount,
  fetchUser,
  type UserRecord,
} from "./payloadClient.js";

const storage = profilePhotoStorage(env);

export class ProfilePhotoError extends Error {
  constructor(readonly code: "invalid_image" | "photo_storage_full") {
    super(code);
  }
}

export async function prepareProfilePhoto(input: Buffer): Promise<Buffer> {
  if (!input.length || input.length > PROFILE_PHOTO_MAX_UPLOAD_BYTES)
    throw new ProfilePhotoError("invalid_image");
  let output: Buffer;
  try {
    const image = sharp(input, {
      limitInputPixels: 16_000_000,
      failOn: "warning",
    });
    const metadata = await image.metadata();
    if (
      !["jpeg", "png", "webp"].includes(metadata.format ?? "") ||
      (metadata.pages ?? 1) !== 1
    )
      throw new ProfilePhotoError("invalid_image");
    output = await image
      .rotate()
      .resize(PROFILE_PHOTO_SIZE, PROFILE_PHOTO_SIZE, { fit: "cover" })
      .webp({ quality: 85 })
      .toBuffer();
  } catch (error) {
    if (error instanceof ProfilePhotoError) throw error;
    throw new ProfilePhotoError("invalid_image");
  }
  if (output.length > PROFILE_PHOTO_MAX_UPLOAD_BYTES)
    throw new ProfilePhotoError("invalid_image");
  return output;
}

// Check actual R2 objects, not a Redis counter that could be lost or miss a failed upload.
// Uploads and profile/account writes are serialized by the single-server account write lock.
export async function assertPhotoBudget(
  store: ProfilePhotoStorage,
  addedBytes: number,
): Promise<void> {
  let total = addedBytes;
  let cursor: string | undefined;
  const cursors = new Set<string>();
  do {
    const page = await store.client.send(
      new ListObjectsV2Command({
        Bucket: store.bucket,
        MaxKeys: 1000,
        ContinuationToken: cursor,
      }),
    );
    for (const object of page.Contents ?? []) {
      if (
        typeof object.Size !== "number" ||
        !Number.isSafeInteger(object.Size) ||
        object.Size < 0
      )
        throw new Error("R2 returned an invalid photo object size");
      total += object.Size;
      if (total > PROFILE_PHOTO_BUDGET_BYTES)
        throw new ProfilePhotoError("photo_storage_full");
    }
    cursor = page.IsTruncated ? page.NextContinuationToken : undefined;
    if (page.IsTruncated && (!cursor || cursors.has(cursor)))
      throw new Error("R2 returned an invalid photo listing cursor");
    if (cursor) cursors.add(cursor);
  } while (cursor);
  if (total > PROFILE_PHOTO_BUDGET_BYTES)
    throw new ProfilePhotoError("photo_storage_full");
}

async function storePhoto(
  store: ProfilePhotoStorage,
  user: { id: number; picture?: string | null },
  photo: Buffer,
  kind: "member" | "staff" = "member",
): Promise<string> {
  await deleteOtherProfilePhotos(user.id, profilePhotoKey(user.picture), kind);
  await assertPhotoBudget(store, photo.length);
  let key: string;
  do {
    key = `${crypto.randomBytes(16).toString("hex")}.webp`;
  } while (isLocalSamplePhoto(key, undefined));
  await store.client.send(
    new PutObjectCommand({
      Bucket: store.bucket,
      Key: key,
      Body: photo,
      ContentType: "image/webp",
      CacheControl: "public, max-age=300",
    }),
  );
  try {
    await createProfilePhoto({
      key,
      bytes: photo.length,
      ...(kind === "member" ? { owner: user.id } : { staffOwner: user.id }),
    });
  } catch (error) {
    try {
      await deleteProfilePhotoObject(store, key);
    } catch (cleanupError) {
      log.error(
        "Failed to remove an unregistered profile photo from R2",
        cleanupError,
      );
    }
    throw error;
  }
  return key;
}

export function createProfilePhotosRouter(
  memberOf: (
    req: express.Request,
    res: express.Response,
  ) => Promise<UserRecord | undefined>,
  staffOf?: (
    req: express.Request,
    res: express.Response,
  ) => Promise<
    NonNullable<Awaited<ReturnType<typeof fetchStaffAccount>>> | undefined
  >,
) {
  const router = express.Router();
  const uploadLimit = rateLimit({
    limit: 5,
    windowMs: 60_000,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({ error: "rate_limited" }),
  });
  router.post(
    "/me/photo",
    uploadLimit,
    async (req, res, next) => {
      const user = await memberOf(req, res);
      if (!user) return;
      if (!storage)
        return res.status(503).json({ error: "photo_upload_disabled" });
      res.locals.memberId = user.id;
      next();
    },
    express.raw({
      type: ["image/jpeg", "image/png", "image/webp"],
      limit: PROFILE_PHOTO_MAX_UPLOAD_BYTES,
    }),
    async (req, res) => {
      if (!storage)
        return res.status(503).json({ error: "photo_upload_disabled" });
      try {
        if (!Buffer.isBuffer(req.body))
          throw new ProfilePhotoError("invalid_image");
        const photo = await prepareProfilePhoto(req.body);
        const memberId: number = res.locals.memberId;
        await withProfileLock(`member:${memberId}`, () =>
          withMemberNamesLock(async () => {
            const user = await fetchUser(memberId);
            if (!user) {
              res.status(401).json({ error: "invalid_token" });
              return;
            }
            const key = await storePhoto(storage, user, photo);
            res
              .set("Cache-Control", "no-store")
              .json({ picture: `photo:${key}` });
          }),
        );
      } catch (error) {
        if (error instanceof ProfilePhotoError)
          return res
            .status(error.code === "photo_storage_full" ? 409 : 400)
            .json({ error: error.code });
        log.error("Profile-photo upload failed", error);
        res.status(503).json({ error: "unavailable" });
      }
    },
  );

  router.post(
    "/me/staff/photo",
    uploadLimit,
    async (req, res, next) => {
      try {
        const staff = await staffOf?.(req, res);
        if (!staff) {
          if (!res.headersSent)
            res.status(401).json({ error: "invalid_token" });
          return;
        }
        if (!storage)
          return void res.status(503).json({ error: "photo_upload_disabled" });
        res.locals.staffId = staff.id;
        next();
      } catch (error) {
        log.error("Failed to authenticate staff photo upload", error);
        res.status(503).json({ error: "unavailable" });
      }
    },
    express.raw({
      type: ["image/jpeg", "image/png", "image/webp"],
      limit: PROFILE_PHOTO_MAX_UPLOAD_BYTES,
    }),
    async (req, res) => {
      if (!storage)
        return void res.status(503).json({ error: "photo_upload_disabled" });
      try {
        if (!Buffer.isBuffer(req.body))
          throw new ProfilePhotoError("invalid_image");
        const photo = await prepareProfilePhoto(req.body);
        const staffId: number = res.locals.staffId;
        await withProfileLock(`staff:${staffId}`, () =>
          withMemberNamesLock(async () => {
            const staff = await fetchStaffAccount(staffId);
            if (
              !staff?.displayName ||
              !["moderator", "super-admin"].includes(staff.role)
            ) {
              res.status(401).json({ error: "invalid_token" });
              return;
            }
            const key = await storePhoto(storage, staff, photo, "staff");
            res
              .set("Cache-Control", "no-store")
              .json({ picture: `photo:${key}` });
          }),
        );
      } catch (error) {
        if (error instanceof ProfilePhotoError)
          return void res
            .status(error.code === "photo_storage_full" ? 409 : 400)
            .json({ error: error.code });
        log.error("Staff profile-photo upload failed", error);
        res.status(503).json({ error: "unavailable" });
      }
    },
  );

  router.post(
    "/admin/:collection/:id/photo",
    uploadLimit,
    async (req, res, next) => {
      const authorization = req.get("authorization");
      if (!authorization?.startsWith("JWT "))
        return res.status(401).json({ error: "invalid_token" });
      try {
        const response = await fetch(`${env.PAYLOAD_URL}/api/admins/me`, {
          headers: { Authorization: authorization },
          signal: AbortSignal.timeout(10_000),
          redirect: "error",
        });
        if (!response.ok) {
          if (response.status === 401 || response.status === 403)
            return res.status(401).json({ error: "invalid_token" });
          throw new Error(`Payload authentication failed: ${response.status}`);
        }
        const result: unknown = await response.json();
        if (
          !result ||
          typeof result !== "object" ||
          !("user" in result) ||
          !result.user ||
          typeof result.user !== "object" ||
          !("role" in result.user) ||
          result.user.role !== "super-admin"
        )
          return res.status(403).json({ error: "forbidden" });
        next();
      } catch (error) {
        log.error("Failed to authenticate photo moderation", error);
        res.status(503).json({ error: "unavailable" });
      }
    },
    express.raw({
      type: ["image/jpeg", "image/png", "image/webp"],
      limit: PROFILE_PHOTO_MAX_UPLOAD_BYTES,
    }),
    async (req, res) => {
      const id = Number(req.params.id);
      const kind =
        req.params.collection === "users"
          ? "member"
          : req.params.collection === "admins"
            ? "staff"
            : undefined;
      if (
        !kind ||
        !Number.isSafeInteger(id) ||
        id < 1 ||
        !Buffer.isBuffer(req.body)
      )
        return res.status(400).json({ error: "invalid_request" });
      if (!storage)
        return res.status(503).json({ error: "photo_upload_disabled" });
      try {
        const photo = await prepareProfilePhoto(req.body);
        await withProfileLock(`${kind}:${id}`, () =>
          withMemberNamesLock(async () => {
            const user =
              kind === "member"
                ? await fetchUser(id)
                : await fetchStaffAccount(id);
            if (!user) {
              res.status(404).json({ error: "not_available" });
              return;
            }
            const key = await storePhoto(storage, user, photo, kind);
            res
              .set("Cache-Control", "no-store")
              .json({ picture: `photo:${key}` });
          }),
        );
      } catch (error) {
        if (error instanceof ProfilePhotoError)
          return res
            .status(error.code === "photo_storage_full" ? 409 : 400)
            .json({ error: error.code });
        log.error("Failed to stage member photo", error);
        res.status(503).json({ error: "unavailable" });
      }
    },
  );

  router.get("/profile-photos/:key", async (req, res) => {
    if (!PROFILE_PHOTO_KEY_PATTERN.test(req.params.key))
      return res.status(404).json({ error: "not_available" });
    const requestedSize = req.query.size;
    if (
      requestedSize !== undefined &&
      (typeof requestedSize !== "string" ||
        !PROFILE_PHOTO_VARIANT_SIZES.some(
          (size) => String(size) === requestedSize,
        ))
    )
      return res.status(400).json({ error: "invalid_request" });
    const localSample = isLocalSamplePhoto(req.params.key, env.NODE_ENV);
    if (!storage && !localSample)
      return res.status(503).json({ error: "photo_upload_disabled" });
    try {
      const photo = await fetchProfilePhoto(req.params.key);
      if (
        !photo ||
        !(photo.owner != null
          ? await fetchUser(photo.owner)
          : photo.staffOwner != null &&
            (await fetchStaffAccount(photo.staffOwner)))
      )
        return res.status(404).json({ error: "not_available" });
      let bytes: Uint8Array;
      if (localSample) {
        bytes = await readLocalSamplePhoto(photo.key);
      } else {
        if (!storage)
          throw new Error("Profile-photo storage is not configured");
        const object = await storage.client.send(
          new GetObjectCommand({
            Bucket: storage.bucket,
            Key: photo.key,
          }),
        );
        if (
          !object.Body ||
          !object.ContentLength ||
          object.ContentLength > PROFILE_PHOTO_MAX_UPLOAD_BYTES
        )
          throw new Error("R2 returned an invalid profile photo");
        bytes = await object.Body.transformToByteArray();
      }
      const output =
        requestedSize && Number(requestedSize) !== PROFILE_PHOTO_SIZE
          ? await sharp(bytes)
              .resize(Number(requestedSize), Number(requestedSize), {
                fit: "cover",
              })
              .webp({ quality: 85 })
              .toBuffer()
          : Buffer.from(bytes);
      res
        .set("Cross-Origin-Resource-Policy", "cross-origin")
        .set("Cache-Control", "public, max-age=300")
        .type("image/webp")
        .send(output);
    } catch (error) {
      if (error instanceof Error && error.name === "NoSuchKey")
        return res.status(404).json({ error: "not_available" });
      log.error("Failed to read a profile photo", error);
      res.status(503).json({ error: "unavailable" });
    }
  });
  return router;
}

import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import {
  galleryObjectKey,
  GALLERY_ID_PATTERN,
  PROFILE_PHOTO_KEY_PATTERN,
} from "./profilePhotos.mjs";

export function profilePhotoStorage(settings) {
  const endpoint = settings.PROFILE_PHOTOS_R2_ENDPOINT;
  const bucket = settings.PROFILE_PHOTOS_R2_BUCKET;
  const accessKeyId = settings.PROFILE_PHOTOS_R2_ACCESS_KEY_ID;
  const secretAccessKey = settings.PROFILE_PHOTOS_R2_SECRET_ACCESS_KEY;
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey)
    return undefined;
  const client = new S3Client({
    endpoint,
    region: "auto",
    credentials: { accessKeyId, secretAccessKey },
    maxAttempts: 1,
    requestHandler: { connectionTimeout: 5000, requestTimeout: 15000 },
  });
  return { client, bucket };
}

export async function deleteGalleryImages(storage, ids) {
  await Promise.all(
    ids
      .filter((id) => GALLERY_ID_PATTERN.test(id))
      .flatMap((id) => [galleryObjectKey(id), galleryObjectKey(id, true)])
      .map((Key) =>
        storage.client.send(
          new DeleteObjectCommand({ Bucket: storage.bucket, Key }),
        ),
      ),
  );
}

export async function deleteProfilePhotoObject(storage, key) {
  if (!PROFILE_PHOTO_KEY_PATTERN.test(key))
    throw new Error("Invalid profile-photo key");
  await storage.client.send(
    new DeleteObjectCommand({ Bucket: storage.bucket, Key: key }),
  );
}

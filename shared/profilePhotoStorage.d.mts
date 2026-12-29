import type { S3Client } from "@aws-sdk/client-s3";
export interface ProfilePhotoStorage {
  client: S3Client;
  bucket: string;
}
export function profilePhotoStorage(settings: {
  PROFILE_PHOTOS_R2_ENDPOINT?: string;
  PROFILE_PHOTOS_R2_BUCKET?: string;
  PROFILE_PHOTOS_R2_ACCESS_KEY_ID?: string;
  PROFILE_PHOTOS_R2_SECRET_ACCESS_KEY?: string;
}): ProfilePhotoStorage | undefined;
export function deleteProfilePhotoObject(
  storage: ProfilePhotoStorage,
  key: string,
): Promise<void>;
export function deleteGalleryImages(
  storage: ProfilePhotoStorage,
  ids: string[],
): Promise<void>;

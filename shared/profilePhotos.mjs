export const PROFILE_PHOTO_SIZE = 300;
export const PROFILE_PHOTO_MAX_SOURCE_BYTES = 10_000_000;
export const PROFILE_PHOTO_BUDGET_BYTES = 5_000_000_000;
export const PROFILE_PHOTO_MAX_UPLOAD_BYTES = 1_000_000;
export const PROFILE_PHOTO_KEY_PATTERN = /^[a-f0-9]{32}\.webp$/;

export function profilePhotoKey(picture) {
  if (typeof picture !== "string" || !picture.startsWith("photo:"))
    return undefined;
  const key = picture.slice(6);
  return PROFILE_PHOTO_KEY_PATTERN.test(key) ? key : undefined;
}

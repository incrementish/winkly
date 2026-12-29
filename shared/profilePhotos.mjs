export const PROFILE_PHOTO_SIZE = 300;
export const PROFILE_PHOTO_VARIANT_SIZES = [
  24, 36, 48, 56, 64, 72, 96, 112, 128, 150, 192, 224, 300,
];
export const PROFILE_PHOTO_MAX_SOURCE_BYTES = 10_000_000;
export const PROFILE_PHOTO_BUDGET_BYTES = 5_000_000_000;
export const PROFILE_PHOTO_MAX_UPLOAD_BYTES = 1_000_000;
export const PROFILE_PHOTO_KEY_PATTERN = /^[a-f0-9]{32}\.webp$/;

// How a gallery image kept in R2 is written in the database.
export const GALLERY_ID_PATTERN = /^r2:[a-f0-9]{32}$/;

export const galleryObjectKey = (id, thumbnail = false) =>
  `gallery/${id.slice(3)}${thumbnail ? ".thumb" : ""}.webp`;

export function profilePhotoKey(picture) {
  if (typeof picture !== "string" || !picture.startsWith("photo:"))
    return undefined;
  const key = picture.slice(6);
  return PROFILE_PHOTO_KEY_PATTERN.test(key) ? key : undefined;
}

export function profilePhotoSrcSet(src) {
  return PROFILE_PHOTO_VARIANT_SIZES.map((size) => {
    const url = new URL(src);
    url.searchParams.set("size", String(size));
    return `${url.href} ${size}w`;
  }).join(", ");
}

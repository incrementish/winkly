import {
  PROFILE_PHOTO_MAX_UPLOAD_BYTES,
  PROFILE_PHOTO_SIZE,
} from "../../../shared/profilePhotos.mjs";

export interface PhotoCropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export async function cropProfilePhoto(
  source: string,
  area: PhotoCropArea,
): Promise<Blob> {
  const image = new Image();
  image.src = source;
  await image.decode();
  if (
    ![area.x, area.y, area.width, area.height].every(Number.isFinite) ||
    area.x < 0 ||
    area.y < 0 ||
    area.width <= 0 ||
    area.height <= 0 ||
    area.x + area.width > image.naturalWidth + 1 ||
    area.y + area.height > image.naturalHeight + 1
  )
    throw new Error("invalid_image");
  const canvas = document.createElement("canvas");
  canvas.width = PROFILE_PHOTO_SIZE;
  canvas.height = PROFILE_PHOTO_SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("invalid_image");
  context.drawImage(
    image,
    area.x,
    area.y,
    area.width,
    area.height,
    0,
    0,
    PROFILE_PHOTO_SIZE,
    PROFILE_PHOTO_SIZE,
  );
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.85),
  );
  if (
    !blob ||
    blob.type !== "image/webp" ||
    blob.size > PROFILE_PHOTO_MAX_UPLOAD_BYTES
  )
    throw new Error("invalid_image");
  return blob;
}

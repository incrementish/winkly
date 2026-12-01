export const PROFILE_PHOTO_SIZE: 300;
export const PROFILE_PHOTO_VARIANT_SIZES: readonly number[];
export const PROFILE_PHOTO_MAX_SOURCE_BYTES: 10000000;
export const PROFILE_PHOTO_BUDGET_BYTES: 5000000000;
export const PROFILE_PHOTO_MAX_UPLOAD_BYTES: 1000000;
export const PROFILE_PHOTO_KEY_PATTERN: RegExp;
export function profilePhotoKey(picture: unknown): string | undefined;
export function profilePhotoSrcSet(src: string): string;

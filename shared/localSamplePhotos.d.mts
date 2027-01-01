export function localSamplePhotoKey(index: number): string;
export function isLocalSamplePhoto(
  key: unknown,
  nodeEnv: string | undefined,
): boolean;
export function writeLocalSamplePhoto(
  key: string,
  bytes: Uint8Array,
): Promise<number>;
export function readLocalSamplePhoto(key: string): Promise<Buffer>;
export function deleteLocalSamplePhoto(key: string): Promise<void>;

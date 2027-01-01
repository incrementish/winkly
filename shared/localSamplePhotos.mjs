import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

const cwd = process.cwd();
const root =
  basename(dirname(cwd)) === "apps" &&
  ["admin", "chat-server"].includes(basename(cwd))
    ? resolve(cwd, "..", "..")
    : cwd;
const directory = join(
  root,
  "apps",
  "web",
  "local-images",
  "cms-profile-photos",
);
const pattern = /^c05a5a6ec05a5a6ec05a5a6e[0-9a-f]{8}\.webp$/;

export function localSamplePhotoKey(index) {
  if (!Number.isSafeInteger(index) || index < 1 || index > 0xffffffff)
    throw new Error("Invalid local sample photo index");
  return `c05a5a6ec05a5a6ec05a5a6e${index.toString(16).padStart(8, "0")}.webp`;
}

export function isLocalSamplePhoto(key, nodeEnv) {
  return (
    nodeEnv !== "production" && typeof key === "string" && pattern.test(key)
  );
}

function photoPath(key) {
  if (!pattern.test(key)) throw new Error("Invalid local sample photo key");
  return join(directory, key);
}

export async function writeLocalSamplePhoto(key, bytes) {
  if (!isLocalSamplePhoto(key, process.env.NODE_ENV))
    throw new Error("Local sample photos are unavailable in production");
  await mkdir(directory, { recursive: true });
  try {
    await writeFile(photoPath(key), bytes, { flag: "wx" });
    return bytes.length;
  } catch (error) {
    if (error?.code !== "EEXIST") throw error;
    return (await readFile(photoPath(key))).length;
  }
}

export async function readLocalSamplePhoto(key) {
  if (!isLocalSamplePhoto(key, process.env.NODE_ENV))
    throw new Error("Local sample photos are unavailable in production");
  return readFile(photoPath(key));
}

export async function deleteLocalSamplePhoto(key) {
  if (!isLocalSamplePhoto(key, process.env.NODE_ENV))
    throw new Error("Local sample photos are unavailable in production");
  try {
    await unlink(photoPath(key));
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
}

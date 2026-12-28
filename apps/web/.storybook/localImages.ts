import { createHash } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import sharp from "sharp";

const directory = fileURLToPath(new URL("../local-images/", import.meta.url));
const route = "/__prototype-images";
const imageName = /^(avatar|generated|[1-5])\.webp$/;
const galleryName = /^[1-5]\.webp$/;
const limit = 1_000_000;

async function gallerySnapshot() {
  await mkdir(directory, { recursive: true });
  const names = (await readdir(directory))
    .filter((name) => galleryName.test(name))
    .sort();
  return Promise.all(
    names.map(async (name) => ({
      name,
      revision: createHash("sha256")
        .update(await readFile(join(directory, name)))
        .digest("hex"),
    })),
  );
}

async function saveGallery(request: IncomingMessage, response: ServerResponse) {
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of request) {
    const buffer: Buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    length += buffer.length;
    if (length > 7_000_000) {
      response.writeHead(413).end();
      return;
    }
    chunks.push(buffer);
  }
  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    response.writeHead(400).end();
    return;
  }
  if (
    !payload ||
    typeof payload !== "object" ||
    !("expected" in payload) ||
    !("images" in payload) ||
    !Array.isArray(payload.expected) ||
    !Array.isArray(payload.images) ||
    payload.images.length > 5
  ) {
    response.writeHead(400).end();
    return;
  }
  const current = await gallerySnapshot();
  if (JSON.stringify(payload.expected) !== JSON.stringify(current)) {
    response.writeHead(409).end();
    return;
  }
  const retained = new Set<string>();
  const added: Buffer[] = [];
  for (const image of payload.images) {
    if (!image || typeof image !== "object") {
      response.writeHead(400).end();
      return;
    }
    if (
      "name" in image &&
      typeof image.name === "string" &&
      current.some((item) => item.name === image.name) &&
      !retained.has(image.name)
    ) {
      retained.add(image.name);
    } else if (
      "data" in image &&
      typeof image.data === "string" &&
      /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(image.data)
    ) {
      const data = Buffer.from(
        image.data.slice("data:image/webp;base64,".length),
        "base64",
      );
      if (
        data.length > limit ||
        data.length < 20 ||
        data.toString("ascii", 0, 4) !== "RIFF" ||
        data.toString("ascii", 8, 12) !== "WEBP"
      ) {
        response.writeHead(400).end();
        return;
      }
      try {
        added.push(
          await sharp(data, { limitInputPixels: 40_000_000 })
            .rotate()
            .resize(500, 500, { fit: "inside", withoutEnlargement: true })
            .webp({ quality: 85 })
            .toBuffer(),
        );
      } catch {
        response.writeHead(400).end();
        return;
      }
    } else {
      response.writeHead(400).end();
      return;
    }
  }

  const removed = current
    .filter((item) => !retained.has(item.name))
    .map((item) => item.name);
  const available = [1, 2, 3, 4, 5]
    .map((item) => `${item}.webp`)
    .filter((name) => !retained.has(name));
  const staging = await mkdtemp(join(directory, ".gallery-"));
  const backedUp: string[] = [];
  const installed: string[] = [];
  let cleanup = true;
  try {
    for (let index = 0; index < added.length; index++)
      await writeFile(join(staging, `new-${available[index]}`), added[index]);
    for (const name of removed) {
      await rename(join(directory, name), join(staging, `old-${name}`));
      backedUp.push(name);
    }
    for (let index = 0; index < added.length; index++) {
      const name = available[index];
      await rename(join(staging, `new-${name}`), join(directory, name));
      installed.push(name);
    }
  } catch (error) {
    try {
      for (const name of installed) await rm(join(directory, name));
      for (const name of backedUp)
        await rename(join(staging, `old-${name}`), join(directory, name));
    } catch (rollbackError) {
      cleanup = false;
      throw new AggregateError(
        [error, rollbackError],
        `Gallery rollback failed; backups are in ${staging}`,
      );
    }
    throw error;
  } finally {
    if (cleanup) await rm(staging, { recursive: true, force: true });
  }
  response
    .writeHead(200, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    })
    .end(JSON.stringify(await gallerySnapshot()));
}

async function handle(request: IncomingMessage, response: ServerResponse) {
  const host = request.headers.host;
  const hostname = host && new URL(`http://${host}`).hostname;
  if (!host || !["localhost", "127.0.0.1", "[::1]"].includes(hostname ?? "")) {
    response.writeHead(403).end();
    return;
  }
  const url = new URL(request.url ?? "/", `http://${host}`);
  const name = url.pathname.slice(route.length + 1);
  if (url.pathname === `${route}/gallery`) {
    if (request.method === "GET") {
      response
        .writeHead(200, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        })
        .end(JSON.stringify(await gallerySnapshot()));
    } else if (
      request.method === "POST" &&
      request.headers.origin === `http://${host}` &&
      request.headers["content-type"] === "application/json"
    ) {
      await saveGallery(request, response);
    } else {
      response.writeHead(403).end();
    }
    return;
  }
  if (request.method === "GET" && url.pathname === route) {
    await mkdir(directory, { recursive: true });
    const files = (await readdir(directory)).filter((file) =>
      imageName.test(file),
    );
    response.writeHead(200, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    response.end(JSON.stringify(files));
    return;
  }
  if (!imageName.test(name)) {
    response.writeHead(404).end();
    return;
  }
  const path = join(directory, name);
  if (request.method === "GET") {
    try {
      let data = await readFile(path);
      if (
        galleryName.test(name) &&
        url.searchParams.get("size") === "thumbnail"
      )
        data = await sharp(data)
          .resize(256, 256, { fit: "inside", withoutEnlargement: true })
          .webp({ quality: 75 })
          .toBuffer();
      response.writeHead(200, {
        "Content-Type": "image/webp",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      response.end(data);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      response.writeHead(404).end();
    }
    return;
  }
  if (request.headers.origin !== `http://${host}`) {
    response.writeHead(403).end();
    return;
  }
  if (request.method === "DELETE") {
    await rm(path, { force: true });
    response.writeHead(204).end();
    return;
  }
  if (
    request.method !== "PUT" ||
    request.headers["content-type"] !== "image/webp"
  ) {
    response.writeHead(405).end();
    return;
  }
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of request) {
    const buffer: Buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    length += buffer.length;
    if (length > limit) {
      response.writeHead(413).end();
      return;
    }
    chunks.push(buffer);
  }
  const data = Buffer.concat(chunks);
  if (
    data.length < 20 ||
    data.toString("ascii", 0, 4) !== "RIFF" ||
    data.toString("ascii", 8, 12) !== "WEBP"
  ) {
    response.writeHead(400).end();
    return;
  }
  let optimized: Buffer;
  try {
    optimized = await sharp(data, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize(500, 500, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    response.writeHead(400).end();
    return;
  }
  await mkdir(directory, { recursive: true });
  try {
    await writeFile(
      path,
      optimized,
      name === "avatar.webp" || name === "generated.webp"
        ? undefined
        : { flag: "wx" },
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    response.writeHead(409).end();
    return;
  }
  response.writeHead(204).end();
}

export function localImages(): Plugin {
  let previous = Promise.resolve();
  return {
    name: "prototype-local-images",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (
          !request.url?.split("?")[0].match(/^\/__prototype-images(?:\/|$)/)
        ) {
          next();
          return;
        }
        previous = previous
          .then(() => handle(request, response))
          .catch((error: unknown) => {
            console.error("Local prototype image storage failed:", error);
            if (!response.headersSent) response.writeHead(500);
            response.end();
          });
      });
    },
  };
}

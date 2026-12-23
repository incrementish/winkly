import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import sharp from "sharp";

const directory = fileURLToPath(new URL("./local-images/", import.meta.url));
const route = "/__prototype-images";
const imageName = /^(avatar|generated|[1-5])\.webp$/;
const limit = 1_000_000;

async function handle(request: IncomingMessage, response: ServerResponse) {
  const host = request.headers.host;
  const hostname = host && new URL(`http://${host}`).hostname;
  if (!host || !["localhost", "127.0.0.1", "[::1]"].includes(hostname ?? "")) {
    response.writeHead(403).end();
    return;
  }
  const url = new URL(request.url ?? "/", `http://${host}`);
  const name = url.pathname.slice(route.length + 1);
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
      const data = await readFile(path);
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
        void handle(request, response).catch((error: unknown) => {
          console.error("Local prototype image storage failed:", error);
          if (!response.headersSent) response.writeHead(500);
          response.end();
        });
      });
    },
  };
}

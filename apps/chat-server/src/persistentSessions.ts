import crypto from "node:crypto";
import { z } from "zod";

import { redis } from "./redis.js";

const ROTATION_INTERVAL_MS = 60_000;
const identitySchema = z.object({
  sub: z.number().int().positive(),
  role: z.enum(["member", "moderator"]),
  authProvider: z.string().min(1).max(32).optional(),
});
const storedSchema = identitySchema.extend({
  generation: z.number().int().nonnegative(),
  rotatedAt: z.number().int().nonnegative(),
});
export type PersistentIdentity = z.infer<typeof identitySchema>;

const keyOf = (id: string) => `chatter:persistent-session:${id}`;

function credential(id: string, generation: number, secret: string): string {
  const body = `${id}.${generation}`;
  const signature = crypto
    .createHmac("sha256", secret)
    .update(`persistent-session:${body}`)
    .digest("base64url");
  return `${body}.${signature}`;
}

function parseCredential(value: unknown, secret: string) {
  if (typeof value !== "string" || value.length > 100) return undefined;
  const match =
    /^([A-Za-z0-9_-]{32})\.(0|[1-9]\d{0,14})\.([A-Za-z0-9_-]{43})$/.exec(value);
  if (!match) return undefined;
  const [, id, rawGeneration] = match;
  if (!id || !rawGeneration) return undefined;
  const generation = Number(rawGeneration);
  if (!Number.isSafeInteger(generation)) return undefined;
  const expected = Buffer.from(credential(id, generation, secret));
  const received = Buffer.from(value);
  if (
    expected.length !== received.length ||
    !crypto.timingSafeEqual(expected, received)
  )
    return undefined;
  return { id, generation };
}

export function persistentSessionId(value: unknown, secret: string) {
  return parseCredential(value, secret)?.id;
}

export async function isPersistentSessionActive(
  id: string,
  identity: Pick<PersistentIdentity, "sub" | "role">,
): Promise<boolean> {
  const value = await redis.get(keyOf(id));
  if (!value) return false;
  const stored = storedSchema.parse(JSON.parse(value));
  return stored.sub === identity.sub && stored.role === identity.role;
}

export async function createPersistentSession(
  identity: PersistentIdentity,
  secret: string,
  now = Date.now(),
): Promise<string> {
  const data = storedSchema.parse({
    ...identity,
    generation: 0,
    rotatedAt: now,
  });
  const id = crypto.randomBytes(24).toString("base64url");
  const result = await redis.set(keyOf(id), JSON.stringify(data), "NX");
  if (result !== "OK") throw new Error("Could not create persistent session");
  return credential(id, 0, secret);
}

export async function renewPersistentSession(
  value: unknown,
  secret: string,
  now = Date.now(),
): Promise<{ identity: PersistentIdentity; credential: string } | undefined> {
  const parsed = parseCredential(value, secret);
  if (!parsed) return undefined;
  const result = await redis.eval(
    `local value = redis.call("GET", KEYS[1])
     if not value then return nil end
     local data = cjson.decode(value)
     local generation = tonumber(ARGV[1])
     if generation ~= data.generation and generation ~= data.generation - 1 then
       return nil
     end
     if generation == data.generation and tonumber(ARGV[2]) - data.rotatedAt >= tonumber(ARGV[3]) then
       data.generation = data.generation + 1
       data.rotatedAt = tonumber(ARGV[2])
       value = cjson.encode(data)
       redis.call("SET", KEYS[1], value)
     end
     return value`,
    1,
    keyOf(parsed.id),
    parsed.generation,
    now,
    ROTATION_INTERVAL_MS,
  );
  if (result === null) return undefined;
  if (typeof result !== "string")
    throw new Error("Unexpected persistent session response");
  const stored = storedSchema.parse(JSON.parse(result));
  return {
    identity: identitySchema.parse(stored),
    credential: credential(parsed.id, stored.generation, secret),
  };
}

export async function revokePersistentSession(
  value: unknown,
  secret: string,
): Promise<string | undefined> {
  const parsed = parseCredential(value, secret);
  if (!parsed) return;
  const result = await redis.eval(
    `local value = redis.call("GET", KEYS[1])
     if not value then return -1 end
     local data = cjson.decode(value)
     local generation = tonumber(ARGV[1])
     if generation ~= data.generation and generation ~= data.generation - 1 then
       return 0
     end
     return redis.call("DEL", KEYS[1])`,
    1,
    keyOf(parsed.id),
    parsed.generation,
  );
  if (result !== -1 && result !== 0 && result !== 1)
    throw new Error("Unexpected persistent session revocation response");
  return result === 0 ? undefined : parsed.id;
}

import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

const require = createRequire(
  new URL("../apps/chat-server/package.json", import.meta.url),
);
const { parse } = require("dotenv");

const targets = [
  ["apps/web/.env", "LOCAL_WEB_"],
  ["apps/admin/.env", "LOCAL_ADMIN_"],
  ["apps/chat-server/.env", "LOCAL_CHAT_"],
  ["deploy/chat-server.env", "PROD_CHAT_"],
  ["deploy/admin.env", "PROD_ADMIN_"],
  ["deploy/stack.env", "PROD_STACK_"],
  ["deploy/seed.env", "PROD_SEED_"],
  ["deploy/backup.env", "PROD_BACKUP_"],
];
const photoKeys = new Set([
  "PROFILE_PHOTOS_R2_ENDPOINT",
  "PROFILE_PHOTOS_R2_BUCKET",
  "PROFILE_PHOTOS_R2_ACCESS_KEY_ID",
  "PROFILE_PHOTOS_R2_SECRET_ACCESS_KEY",
]);
const seedKeys = ["SEED_ADMIN_EMAIL", "SEED_ADMIN_PASSWORD"];

export function configKey(prefix, key) {
  if (seedKeys.includes(key) && ["LOCAL_ADMIN_", "PROD_SEED_"].includes(prefix))
    return key;
  if (photoKeys.has(key) && /^(LOCAL|PROD)_(ADMIN|CHAT)_$/.test(prefix))
    return `${prefix.startsWith("LOCAL") ? "LOCAL" : "PROD"}_${key}`;
  return `${prefix}${key}`;
}

function readEnv(path) {
  return existsSync(path) ? parse(readFileSync(path)) : {};
}

export const parseSettings = (text) => parse(text);
export function readSettings(root) {
  return readEnv(join(root, ".env"));
}

export function quoteEnvValue(value) {
  if (/[\r\n]/.test(value))
    throw new Error("Multiline settings are not supported.");
  if (!value.includes("'")) return `'${value}'`;
  if (!/["\\$]/.test(value)) return `"${value}"`;
  throw new Error("A setting cannot be represented safely in an env file.");
}

export function mergeRemoteEnv(localText, remoteText, allowEmpty = false) {
  const local = parse(localText);
  const remote = parse(remoteText);
  const protectedKeys = new Set([
    "PAYLOAD_SERVICE_API_KEY",
    "BAN_HASH_SALT",
    "AUTH_TOKEN_SECRET",
  ]);
  const added = [];
  const changed = [];
  for (const [name, value] of Object.entries(local)) {
    if (
      value === "" &&
      (protectedKeys.has(name) || !allowEmpty || !(name in remote))
    )
      continue;
    if (remote[name] === value) continue;
    (name in remote ? changed : added).push(name);
  }
  const touched = new Set([...added, ...changed]);
  const written = new Set();
  const lines = remoteText.split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  const merged = [];
  for (const line of lines) {
    const name = /^([A-Z][A-Z0-9_]*)=/.exec(line)?.[1];
    if (name && touched.has(name)) {
      if (!written.has(name))
        merged.push(`${name}=${quoteEnvValue(local[name])}`);
      written.add(name);
    } else {
      merged.push(line);
    }
  }
  for (const name of added)
    merged.push(`${name}=${quoteEnvValue(local[name])}`);
  return { added, changed, text: `${merged.join("\n")}\n` };
}

function shellQuote(value) {
  if (/[\r\n]/.test(value))
    throw new Error("Multiline settings are not supported.");
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function writePrivate(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  if (existsSync(path) && readFileSync(path, "utf8") === text) {
    chmodSync(path, 0o600);
    return;
  }
  const temporary = `${path}.${randomBytes(12).toString("hex")}.tmp`;
  try {
    writeFileSync(temporary, text, { mode: 0o600, flag: "wx" });
    renameSync(temporary, path);
  } finally {
    if (existsSync(temporary)) unlinkSync(temporary);
  }
}

function setLine(text, key, value) {
  const expression = new RegExp(`^${key}=.*$`, "m");
  let encoded;
  try {
    encoded = quoteEnvValue(value);
  } catch (error) {
    throw new Error(`${key}: ${error.message}`);
  }
  const line = `${key}=${encoded}`;
  return expression.test(text)
    ? text.replace(expression, () => line)
    : `${text.trimEnd()}\n${line}\n`;
}

export function updateConfig(root, changes) {
  const file = join(root, ".env");
  let text = readFileSync(file, "utf8");
  for (const [key, value] of Object.entries(changes))
    text = setLine(text, key, value);
  writePrivate(file, text);
}

export function generateEnv(root) {
  const file = join(root, ".env");
  const example = readFileSync(join(root, ".env.example"), "utf8");
  const current = readEnv(file);
  let text = existsSync(file) ? readFileSync(file, "utf8") : example;
  let migrated = current.WINKLY_ENV_VERSION !== "1";
  if (migrated) {
    text = example;
    const values = {};
    for (const [key, value] of Object.entries(current)) {
      if (key !== "WINKLY_ENV_VERSION") values[key] = value;
    }
    for (const [path, prefix] of targets) {
      for (const [key, value] of Object.entries(readEnv(join(root, path)))) {
        const name = configKey(prefix, key);
        if (seedKeys.includes(name) && current[name]) continue;
        if (values[name] && value && values[name] !== value)
          throw new Error(
            `Conflicting existing values for ${name}; resolve them before importing.`,
          );
        if (value || !(name in values)) values[name] = value;
      }
    }
    for (const [key, value] of Object.entries(values))
      text = setLine(text, key, value);
  }
  let settings = parse(text);
  if (settings.WINKLY_ENV_VERSION !== "1")
    throw new Error("Unsupported root .env version.");

  for (const key of seedKeys) {
    const oldKeys = [`LOCAL_ADMIN_${key}`, `PROD_SEED_${key}`];
    const present = oldKeys.filter((name) => name in settings);
    if (!present.length) continue;
    if (!settings[key]) {
      const values = [
        ...new Set(present.map((name) => settings[name]).filter(Boolean)),
      ];
      if (values.length > 1)
        throw new Error(
          `Conflicting ${key} values; set ${key} in the root .env to the chosen value before generating.`,
        );
      text = setLine(text, key, values[0] ?? "");
    }
    for (const name of oldKeys)
      text = text.replace(new RegExp(`^${name}=.*(?:\\r?\\n|$)`, "gm"), "");
    migrated = true;
  }
  settings = parse(text);

  const outputs = targets.map(([path, prefix]) => {
    const entries = Object.entries(settings)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, value]) => [key.slice(prefix.length), value]);
    if (/^(LOCAL|PROD)_(ADMIN|CHAT)_$/.test(prefix)) {
      const photoPrefix = prefix.startsWith("LOCAL") ? "LOCAL_" : "PROD_";
      for (const key of photoKeys) {
        const value = settings[photoPrefix + key];
        if (value !== undefined) entries.push([key, value]);
      }
    }
    if (prefix === "LOCAL_ADMIN_" || prefix === "PROD_SEED_") {
      for (const key of seedKeys) {
        if (settings[key] !== undefined) entries.push([key, settings[key]]);
      }
    }
    const encode = path === "deploy/backup.env" ? shellQuote : quoteEnvValue;
    const body = entries
      .map(([key, value]) => {
        try {
          return `${key}=${encode(value)}`;
        } catch (error) {
          throw new Error(`${configKey(prefix, key)}: ${error.message}`);
        }
      })
      .join("\n");
    return [
      path,
      `# Generated from the root .env; edit the root file instead.\n${body}\n`,
    ];
  });

  if (migrated || !existsSync(file)) writePrivate(file, text);
  for (const [path, content] of outputs)
    writePrivate(join(root, path), content);
  return { migrated };
}

// Sends the settings in deploy/chat-server.env to the production machine and recreates the chat-server with them.
//   npm run env:push            (only restarts when something changed)
//   npm run env:push -- --restart
// Every setting with a value here replaces the one on the machine, or is added. Empty values are ignored unless
// --allow-empty is supplied; the three the machine made for itself are never overwritten with nothing. Settings that
// are not in this file are left alone. Values are never printed. DEPLOY_HOST, DEPLOY_USER (deploy) and
// DEPLOY_SSH_KEY_FILE (~/.ssh/chatter_deploy) change where it goes, as for seed:prod.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { mergeRemoteEnv, parseSettings, readSettings } from "./envConfig.mjs";

const settings = readSettings(process.cwd());
const host =
  process.env.DEPLOY_HOST ||
  settings.DEPLOY_HOST ||
  "chatter-drexx-api.duckdns.org";
const user = process.env.DEPLOY_USER || settings.DEPLOY_USER || "deploy";
const key =
  process.env.DEPLOY_SSH_KEY_FILE ||
  settings.DEPLOY_SSH_KEY_FILE ||
  join(homedir(), ".ssh", "chatter_deploy");
const LOCAL_FILE = "deploy/chat-server.env";
const REMOTE_FILE = "/opt/chatter/deploy/chat-server.env";
const COMPOSE =
  "docker compose --env-file deploy/stack.env -f docker-compose.prod.yml";
function fail(message) {
  console.error(message);
  process.exit(1);
}

function ssh(remote, input) {
  const result = spawnSync(
    "ssh",
    [
      "-i",
      key,
      "-o",
      "BatchMode=yes",
      "-o",
      "ConnectTimeout=15",
      "-o",
      "StrictHostKeyChecking=accept-new",
      `${user}@${host}`,
      remote,
    ],
    { input, encoding: "utf8", stdio: ["pipe", "pipe", "inherit"] },
  );
  if (result.status !== 0) fail(`ssh failed (${result.status}).`);
  return result.stdout;
}

function settingsOf(text) {
  return new Map(Object.entries(parseSettings(text)));
}

let localText;
try {
  localText = readFileSync(LOCAL_FILE, "utf8");
} catch {
  fail(
    `${LOCAL_FILE} not found: configure the root .env and run npm run env:generate.`,
  );
}
const local = settingsOf(localText);
const placeholders = [...local]
  .filter(([, value]) => value.includes(".example."))
  .map(([name]) => name);
if (placeholders.length > 0) {
  fail(`Still an example value in ${LOCAL_FILE}: ${placeholders.join(", ")}.`);
}

const { added, changed, text } = mergeRemoteEnv(
  localText,
  ssh(`cat ${REMOTE_FILE}`),
  process.argv.includes("--allow-empty"),
);
const touched = new Set([...added, ...changed]);

const forceRestart = process.argv.includes("--restart");
if (touched.size === 0 && !forceRestart) {
  console.log("The machine already has these settings. Nothing to do.");
  process.exit(0);
}

if (touched.size > 0) {
  ssh(
    `set -e; umask 077; cp -p ${REMOTE_FILE} ${REMOTE_FILE}.bak; cat > ${REMOTE_FILE}.tmp; mv ${REMOTE_FILE}.tmp ${REMOTE_FILE}`,
    text,
  );
  if (added.length > 0) console.log(`Added: ${added.join(", ")}`);
  if (changed.length > 0) console.log(`Changed: ${changed.join(", ")}`);
}

console.log("Recreating the chat-server...");
const restart = spawnSync(
  "ssh",
  [
    "-i",
    key,
    "-o",
    "BatchMode=yes",
    `${user}@${host}`,
    `cd /opt/chatter && ${COMPOSE} up -d --force-recreate chat-server`,
  ],
  { stdio: "inherit" },
);
if (restart.status !== 0) fail("Could not recreate the chat-server.");

const base = (local.get("PUBLIC_API_URL") || `https://${host}`).replace(
  /\/$/,
  "",
);
for (let attempt = 0; attempt < 15; attempt += 1) {
  try {
    const response = await fetch(`${base}/auth/providers`);
    if (response.ok) {
      console.log(`${base}/auth/providers: ${await response.text()}`);
      process.exit(0);
    }
  } catch {
    // The server is still starting.
  }
  await new Promise((resolve) => setTimeout(resolve, 2000));
}
fail(`The chat-server did not answer at ${base}/auth/providers in time.`);

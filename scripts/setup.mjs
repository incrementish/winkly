// One-time setup of a fresh clone for local development: installs the dependencies, creates the .env files with
// generated secrets, starts Postgres and Redis (Docker) and seeds the admin database. Safe to run again: it keeps
// every setting that is already filled in and the seed skips what exists. Development only, never use it for a server.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const secret = () => randomBytes(32).toString("hex");
const step = (message) => console.log(`\n==> ${message}`);

function fail(message) {
  console.error(`\nSetup stopped: ${message}`);
  process.exit(1);
}

function run(command, args, { capture = false } = {}) {
  return spawnSync(command, args, {
    cwd: root,
    shell: true,
    encoding: "utf8",
    stdio: capture ? "pipe" : "inherit",
  });
}

const major = Number(process.versions.node.split(".")[0]);

if (major < 20) {
  fail(`Node 20 or newer is needed, this is ${process.versions.node}.`);
}

if (run("docker", ["info"], { capture: true }).status !== 0) {
  fail(
    "Docker is not installed or not running. Start Docker Desktop and run this again.",
  );
}

step("Installing dependencies");

if (run("npm", ["install"]).status !== 0) {
  fail("npm install failed.");
}

const { parse } = createRequire(
  new URL("../apps/chat-server/package.json", import.meta.url),
)("dotenv");
const { generateEnv, readSettings, updateConfig } =
  await import("./envConfig.mjs");

step("Creating the .env files");
generateEnv(root);
const source = readSettings(root);
const generated = {};
if (!source.SEED_ADMIN_EMAIL) generated.SEED_ADMIN_EMAIL = "admin@example.com";
if (!source.SEED_ADMIN_PASSWORD) generated.SEED_ADMIN_PASSWORD = secret();
for (const key of [
  "LOCAL_ADMIN_PAYLOAD_SECRET",
  "LOCAL_CHAT_BAN_HASH_SALT",
  "LOCAL_CHAT_AUTH_TOKEN_SECRET",
]) {
  const value = source[key];
  if (!value || value === "YOUR_SECRET_HERE") generated[key] = secret();
}
updateConfig(root, generated);
generateEnv(root);
let chatServer = parse(readFileSync(join(root, "apps/chat-server/.env")));

step("Starting Postgres and Redis");

if (run("docker", ["compose", "up", "-d", "--wait"]).status !== 0) {
  fail(
    "docker compose could not start Postgres and Redis. Is something else using port 5432 or 6379?",
  );
}

step("Seeding the admin database (first admin, sample rooms, terms, API key)");

const seed = run("npm", ["run", "seed", "--workspace", "apps/admin"], {
  capture: true,
});
const seedOutput = `${seed.stdout}${seed.stderr}`.replace(
  /\u001b\[[0-9;]*m/g,
  "",
);

if (seed.status !== 0) {
  console.error(seedOutput);
  fail("the seed failed (output above).");
}

console.log(
  seedOutput
    .split(/\r?\n/)
    .filter(
      (line) => /INFO:/.test(line) && !/PAYLOAD_SERVICE_API_KEY/.test(line),
    )
    .join("\n"),
);

const printedKey = seedOutput.match(
  /PAYLOAD_SERVICE_API_KEY[\s\S]*?:\s*([0-9a-f]{64})/,
)?.[1];

if (printedKey) {
  updateConfig(root, { LOCAL_CHAT_PAYLOAD_SERVICE_API_KEY: printedKey });
  generateEnv(root);
  chatServer = parse(readFileSync(join(root, "apps/chat-server/.env")));
  console.log("Saved the chat-server's API key in the root .env.");
} else if (!chatServer.PAYLOAD_SERVICE_API_KEY) {
  fail(
    "the database already has the chat-server's account, but its API key is not in apps/chat-server/.env and cannot be shown again.\n" +
      "Reset the local database and run this again: docker compose down -v",
  );
}

console.log(`
Done. Start everything with: npm start
  Chat      http://localhost:5173
  Admin     http://localhost:3000/admin   (credentials are in the root .env)
Stop with: npm run stop`);

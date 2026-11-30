import assert from "node:assert/strict";
import {
  unlinkSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  generateEnv,
  mergeRemoteEnv,
  parseSettings,
  updateConfig,
} from "./envConfig.mjs";

const example = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "..", ".env.example"),
  "utf8",
);

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "winkly-env-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, ".env.example"), example);
  return root;
}

function write(root, path, text) {
  const target = join(root, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text);
}

function read(root, path) {
  return parseSettings(readFileSync(join(root, path)));
}

test("imports existing local and production settings, then regenerates from the root", (t) => {
  const root = fixture(t);
  write(root, ".env", "REDIS_URL=redis://old\n");
  write(
    root,
    "apps/chat-server/.env",
    "AUTH_TOKEN_SECRET=local-secret\nPROFILE_PHOTOS_R2_BUCKET=local-bucket\nCUSTOM_FLAG=enabled\n",
  );
  write(
    root,
    "apps/admin/.env",
    "PROFILE_PHOTOS_R2_BUCKET=local-bucket\nSEED_ADMIN_PASSWORD='p#ss word'\n",
  );
  write(
    root,
    "deploy/chat-server.env",
    "AUTH_TOKEN_SECRET=production-secret\nPROFILE_PHOTOS_R2_BUCKET=production-bucket\n",
  );
  write(root, "deploy/backup.env", "KEEP_DAYS=17\n");

  assert.equal(generateEnv(root).migrated, true);
  const source = read(root, ".env");
  assert.equal(source.REDIS_URL, "redis://old");
  assert.equal(source.LOCAL_CHAT_AUTH_TOKEN_SECRET, "local-secret");
  assert.equal(source.PROD_CHAT_AUTH_TOKEN_SECRET, "production-secret");
  assert.equal(source.LOCAL_CHAT_CUSTOM_FLAG, "enabled");
  assert.equal(source.LOCAL_ADMIN_SEED_ADMIN_PASSWORD, "p#ss word");
  assert.equal(
    read(root, "apps/admin/.env").PROFILE_PHOTOS_R2_BUCKET,
    "local-bucket",
  );
  assert.equal(
    read(root, "apps/chat-server/.env").PROFILE_PHOTOS_R2_BUCKET,
    "local-bucket",
  );
  assert.equal(
    read(root, "deploy/admin.env").PROFILE_PHOTOS_R2_BUCKET,
    "production-bucket",
  );
  assert.equal(
    read(root, "deploy/chat-server.env").PROFILE_PHOTOS_R2_BUCKET,
    "production-bucket",
  );

  updateConfig(root, { LOCAL_CHAT_AUTH_TOKEN_SECRET: "changed" });
  unlinkSync(join(root, "apps/chat-server/.env"));
  unlinkSync(join(root, "deploy/admin.env"));
  assert.equal(generateEnv(root).migrated, false);
  assert.equal(
    read(root, "apps/chat-server/.env").AUTH_TOKEN_SECRET,
    "changed",
  );
  assert.equal(
    read(root, "deploy/chat-server.env").AUTH_TOKEN_SECRET,
    "production-secret",
  );
  assert.equal(
    read(root, "deploy/admin.env").PROFILE_PHOTOS_R2_BUCKET,
    "production-bucket",
  );
  assert.equal(read(root, "deploy/backup.env").KEEP_DAYS, "17");
});

test("rejects conflicting existing shared photo settings before writing anything", (t) => {
  const root = fixture(t);
  write(root, "apps/admin/.env", "PROFILE_PHOTOS_R2_BUCKET=one\n");
  write(root, "apps/chat-server/.env", "PROFILE_PHOTOS_R2_BUCKET=two\n");
  assert.throws(() => generateEnv(root), /Conflicting existing values/);
  assert.equal(read(root, "apps/admin/.env").PROFILE_PHOTOS_R2_BUCKET, "one");
  assert.throws(() => readFileSync(join(root, ".env")), /ENOENT/);
});

test("fails explicitly when a value cannot be represented safely", (t) => {
  const root = fixture(t);
  generateEnv(root);
  assert.throws(
    () => updateConfig(root, { LOCAL_CHAT_VALUE: "both'\"quotes" }),
    /represented safely/,
  );
  assert.throws(
    () => updateConfig(root, { LOCAL_CHAT_VALUE: "quote'and$dollar" }),
    /represented safely/,
  );
});

test("production merge preserves remote values for blank generated settings", () => {
  const local =
    "AUTH_TOKEN_SECRET=''\nPROFILE_PHOTOS_R2_BUCKET=''\nWEB_ORIGIN='https://new.test'\n";
  const remote =
    "AUTH_TOKEN_SECRET=secret\nPROFILE_PHOTOS_R2_BUCKET=bucket\nWEB_ORIGIN=https://old.test\n";
  const result = mergeRemoteEnv(local, remote);
  assert.deepEqual(result.changed, ["WEB_ORIGIN"]);
  assert.deepEqual(parseSettings(result.text), {
    AUTH_TOKEN_SECRET: "secret",
    PROFILE_PHOTOS_R2_BUCKET: "bucket",
    WEB_ORIGIN: "https://new.test",
  });
  const cleared = mergeRemoteEnv(local, remote, true);
  assert.equal(parseSettings(cleared.text).PROFILE_PHOTOS_R2_BUCKET, "");
  assert.equal(parseSettings(cleared.text).AUTH_TOKEN_SECRET, "secret");
});

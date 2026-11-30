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
  assert.equal(source.SEED_ADMIN_PASSWORD, "p#ss word");
  assert.equal(read(root, "apps/admin/.env").SEED_ADMIN_PASSWORD, "p#ss word");
  assert.equal(read(root, "deploy/seed.env").SEED_ADMIN_PASSWORD, "p#ss word");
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

test("requires an explicit choice when existing admin credentials differ", (t) => {
  const root = fixture(t);
  const original =
    "WINKLY_ENV_VERSION=1\nSEED_ADMIN_EMAIL=\nLOCAL_ADMIN_SEED_ADMIN_EMAIL=local@test.example\nPROD_SEED_SEED_ADMIN_EMAIL=prod@test.example\nLOCAL_ADMIN_SEED_ADMIN_PASSWORD=local-password\nPROD_SEED_SEED_ADMIN_PASSWORD=prod-password\n";
  write(root, ".env", original);
  assert.throws(() => generateEnv(root), /Conflicting SEED_ADMIN_EMAIL/);
  assert.equal(readFileSync(join(root, ".env"), "utf8"), original);
  updateConfig(root, {
    SEED_ADMIN_EMAIL: "prod@test.example",
    SEED_ADMIN_PASSWORD: "prod-password",
  });
  generateEnv(root);
  const source = read(root, ".env");
  assert.equal(source.LOCAL_ADMIN_SEED_ADMIN_EMAIL, undefined);
  assert.equal(source.PROD_SEED_SEED_ADMIN_PASSWORD, undefined);
  for (const path of ["apps/admin/.env", "deploy/seed.env"]) {
    const generated = read(root, path);
    assert.equal(generated.SEED_ADMIN_EMAIL, "prod@test.example");
    assert.equal(generated.SEED_ADMIN_PASSWORD, "prod-password");
  }
});

test("migrates matching legacy admin credentials without a prompt", (t) => {
  const root = fixture(t);
  write(
    root,
    ".env",
    "WINKLY_ENV_VERSION=1\nLOCAL_ADMIN_SEED_ADMIN_PASSWORD=shared\nPROD_SEED_SEED_ADMIN_PASSWORD=shared\n",
  );
  generateEnv(root);
  assert.equal(read(root, ".env").SEED_ADMIN_PASSWORD, "shared");
  assert.equal(read(root, "apps/admin/.env").SEED_ADMIN_PASSWORD, "shared");
  assert.equal(read(root, "deploy/seed.env").SEED_ADMIN_PASSWORD, "shared");
});

test("imports an explicitly chosen shared admin when legacy files differ", (t) => {
  const root = fixture(t);
  write(root, ".env", "SEED_ADMIN_PASSWORD=chosen-password\n");
  write(root, "apps/admin/.env", "SEED_ADMIN_PASSWORD=local-password\n");
  write(root, "deploy/seed.env", "SEED_ADMIN_PASSWORD=prod-password\n");
  generateEnv(root);
  assert.equal(
    read(root, "apps/admin/.env").SEED_ADMIN_PASSWORD,
    "chosen-password",
  );
  assert.equal(
    read(root, "deploy/seed.env").SEED_ADMIN_PASSWORD,
    "chosen-password",
  );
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

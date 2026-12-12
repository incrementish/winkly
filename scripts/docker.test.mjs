import assert from "node:assert/strict";
import { test } from "node:test";

import { ensureDocker } from "./docker.mjs";

function docker(results, platform = "win32") {
  const calls = [];
  const messages = [];
  const execute = (command, args, options) => {
    calls.push({ command, args, options });
    const result = results.shift();
    assert.ok(result, "unexpected Docker command");
    return result;
  };
  return {
    calls,
    messages,
    run: () =>
      ensureDocker({ platform, execute, log: (msg) => messages.push(msg) }),
  };
}

test("leaves an already running Docker engine alone", () => {
  const mock = docker([{ status: 0 }]);
  mock.run();
  assert.deepEqual(
    mock.calls.map(({ args }) => args),
    [["info"]],
  );
  assert.deepEqual(mock.messages, []);
});

test("starts Docker Desktop and checks that the engine is ready", () => {
  for (const platform of ["win32", "darwin"]) {
    const mock = docker(
      [{ status: 1 }, { status: 0 }, { status: 0 }],
      platform,
    );
    mock.run();
    assert.deepEqual(
      mock.calls.map(({ args }) => args),
      [["info"], ["desktop", "start", "--timeout", "180"], ["info"]],
    );
    assert.match(mock.messages[0], /Starting Docker Desktop/);
  }
});

test("reports a missing Docker executable without trying to start Desktop", () => {
  const mock = docker([{ status: null, error: { code: "ENOENT" } }]);
  assert.throws(mock.run, /Docker was not found/);
  assert.equal(mock.calls.length, 1);
});

test("reports Desktop startup failures and an unavailable engine", () => {
  const failed = docker([
    { status: 1 },
    { status: 1, stderr: "startup failed" },
  ]);
  assert.throws(failed.run, /Could not start Docker Desktop.*startup failed/);
  assert.equal(failed.calls.length, 2);

  const notReady = docker([
    { status: 1 },
    { status: 0 },
    { status: 1, stderr: "connection failed" },
  ]);
  assert.throws(notReady.run, /engine is not available.*connection failed/);
});

test("asks Linux users to start their daemon without launching Desktop", () => {
  const mock = docker([{ status: 1 }], "linux");
  assert.throws(mock.run, /Start the Docker daemon/);
  assert.equal(mock.calls.length, 1);
});

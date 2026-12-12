import { spawnSync } from "node:child_process";

export function ensureDocker({
  platform = process.platform,
  execute = spawnSync,
  log = console.log,
} = {}) {
  const info = () =>
    execute("docker", ["info"], {
      encoding: "utf8",
      timeout: 15_000,
      windowsHide: true,
    });

  const initial = info();
  if (initial.status === 0) return;

  if (initial.error?.code === "ENOENT") {
    throw new Error("Docker was not found. Install Docker and try again.");
  }

  if (platform !== "win32" && platform !== "darwin") {
    throw new Error(
      "Docker is not available. Start the Docker daemon and try again.",
    );
  }

  log("Starting Docker Desktop...");
  const start = execute("docker", ["desktop", "start", "--timeout", "180"], {
    encoding: "utf8",
    timeout: 185_000,
    windowsHide: true,
  });
  if (start.status !== 0) {
    const detail = start.stderr?.trim() || start.error?.message;
    throw new Error(
      `Could not start Docker Desktop.${detail ? ` ${detail}` : ""} Start it manually and try again.`,
    );
  }

  const ready = info();
  if (ready.status !== 0) {
    const detail = ready.stderr?.trim() || ready.error?.message;
    throw new Error(
      `Docker Desktop started, but the Docker engine is not available.${detail ? ` ${detail}` : ""}`,
    );
  }
}

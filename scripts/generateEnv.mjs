import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generateEnv } from "./envConfig.mjs";

try {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const { migrated } = generateEnv(root);
  console.log(
    migrated
      ? "Imported existing settings into the root .env and generated service files."
      : "Generated service files from the root .env.",
  );
} catch (error) {
  console.error(`Environment generation failed: ${error.message}`);
  process.exitCode = 1;
}

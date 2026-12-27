import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

export function sessionProxy(mode: string) {
  const env = loadEnv(
    mode,
    fileURLToPath(new URL(".", import.meta.url)),
    "VITE_",
  );
  return {
    "/api/session": {
      target: env.VITE_CHAT_SERVER_URL || "http://localhost:4000",
      changeOrigin: true,
    },
  };
}

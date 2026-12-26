import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { localImages } from "./localImages";

export default defineConfig({
  publicDir: fileURLToPath(new URL("../public", import.meta.url)),
  envDir: fileURLToPath(new URL("..", import.meta.url)),
  server: { watch: { ignored: ["**/local-images/**"] } },
  plugins: [react(), tailwindcss(), localImages()],
});

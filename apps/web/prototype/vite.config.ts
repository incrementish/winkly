import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { localImages } from "./localImages";
import { sessionProxy } from "../sessionProxy";

export default defineConfig(({ mode }) => ({
  publicDir: fileURLToPath(new URL("../public", import.meta.url)),
  envDir: fileURLToPath(new URL("..", import.meta.url)),
  server: {
    watch: { ignored: ["**/local-images/**"] },
    proxy: sessionProxy(mode),
  },
  plugins: [react(), tailwindcss(), localImages()],
}));

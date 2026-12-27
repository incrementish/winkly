import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";
import { sessionProxy } from "./sessionProxy";

const nodeTests = [
  "legacy/chat/age.test.ts",
  "legacy/chat/clock.test.ts",
  "legacy/chat/gifs.test.ts",
  "legacy/chat/mentions.test.ts",
  "legacy/chat/picture.test.ts",
  "legacy/chat/roomEvents.test.ts",
  "legacy/chat/runs.test.ts",
  "legacy/chat/youtube.test.ts",
  "legacy/components/messagePresentation.test.ts",
  "legacy/nickname.test.ts",
  "legacy/profile.test.ts",
  "legacy/roomThemes.test.ts",
  "legacy/serverParity.test.ts",
  "scripts/**/*.test.ts",
];

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  server: {
    // chat-server only allows this origin through CORS.
    port: 5173,
    strictPort: true,
    proxy: sessionProxy(mode),
    watch: {
      ignored: [
        "**/playwright-report/**",
        "**/test-results/**",
        "**/local-images/**",
      ],
    },
  },
  test: {
    maxWorkers: 2,
    testTimeout: 15_000,
    reporters: process.env.CI ? ["default", "json"] : ["default"],
    outputFile: { json: "test-results/vitest.json" },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: nodeTests,
        },
      },
      {
        extends: true,
        test: {
          name: "ui",
          environment: "jsdom",
          setupFiles: ["./legacy/test/setup.ts"],
          include: ["legacy/**/*.test.{ts,tsx}"],
          exclude: [...configDefaults.exclude, ...nodeTests],
        },
      },
    ],
  },
}));

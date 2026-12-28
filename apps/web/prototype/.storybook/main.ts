import tailwindcss from "@tailwindcss/vite";
import type { StorybookConfig } from "@storybook/react-vite";
import { mergeConfig } from "vite";
import { fileURLToPath } from "node:url";
import { localImages } from "../localImages.ts";
import { sessionProxy } from "../../sessionProxy.ts";

const config: StorybookConfig = {
  stories: [
    "../src/**/*.stories.@(ts|tsx)",
    "../../components/**/*.stories.@(ts|tsx)",
    "../../src/**/*.stories.@(ts|tsx)",
  ],
  framework: "@storybook/react-vite",
  core: {
    disableTelemetry: true,
    builder: {
      name: "@storybook/builder-vite",
      options: { viteConfigPath: null },
    },
  },
  viteFinal: (current) =>
    mergeConfig(current, {
      envDir: fileURLToPath(new URL("../..", import.meta.url)),
      publicDir: fileURLToPath(new URL("../../public", import.meta.url)),
      plugins: [tailwindcss(), localImages()],
      server: {
        watch: { ignored: ["**/local-images/**"] },
        proxy: sessionProxy("development"),
      },
    }),
};

export default config;

import tailwindcss from "@tailwindcss/vite";
import type { StorybookConfig } from "@storybook/react-vite";
import { mergeConfig } from "vite";
import { fileURLToPath } from "node:url";

const config: StorybookConfig = {
  stories: [
    "../src/**/*.stories.@(ts|tsx)",
    "../../components/**/*.stories.@(ts|tsx)",
  ],
  framework: "@storybook/react-vite",
  core: { disableTelemetry: true },
  viteFinal: (current) =>
    mergeConfig(current, {
      envDir: fileURLToPath(new URL("../..", import.meta.url)),
      plugins: [tailwindcss()],
    }),
};

export default config;

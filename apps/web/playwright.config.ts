import { defineConfig, devices } from "@playwright/test";

const port = 5176;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./e2e-current",
  outputDir: "./test-results-current",
  reporter: "list",
  use: {
    baseURL,
    locale: "en-US",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: `npx vite --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
  },
});

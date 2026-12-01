import { defineConfig } from "@playwright/test";
import { readFileSync } from "node:fs";

// Playwright 不自动加载 .env.local
try {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1] && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch {
  /* .env.local 可选 */
}
process.env.WL_SERVICE_KEY ??= readFileSync(
  "D:/claude/.secrets/wl-service-key.txt",
  "utf8",
).trim();

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3100",
    trace: "retain-on-failure",
    channel: "msedge",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "edge",
      use: { storageState: "tests/e2e/.auth/user.json", channel: "msedge" },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    command: "npm run dev -- --port 3100",
    url: "http://localhost:3100/login",
    timeout: 120_000,
    reuseExistingServer: true,
    env: { WL_DIST_DIR: ".next-e2e" },
  },
});

import { defineConfig } from "@playwright/test";
import { readFileSync } from "node:fs";

for (const file of [".env.local", ".env.e2e.local"]) {
  try {
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (match?.[1] && !process.env[match[1]]) process.env[match[1]] = match[2];
    }
  } catch {
    // 本地环境文件可选
  }
}
if (!process.env.WL_SERVICE_KEY && process.env.WL_SERVICE_KEY_FILE) {
  process.env.WL_SERVICE_KEY = readFileSync(process.env.WL_SERVICE_KEY_FILE, "utf8").trim();
}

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
    serviceWorkers: "block",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "edge-static",
      use: { storageState: "tests/e2e/.auth/user.json", channel: "msedge" },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    command: "node scripts/serve-static.mjs 3100",
    url: "http://localhost:3100/login/",
    timeout: 30_000,
    reuseExistingServer: false,
  },
});

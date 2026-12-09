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
  testMatch: /pages-smoke\.spec\.ts/,
  timeout: 90_000,
  reporter: [["list"]],
  use: {
    baseURL: "https://hyper0317.github.io/worklog",
    trace: "retain-on-failure",
    channel: "msedge",
    serviceWorkers: "block",
  },
});

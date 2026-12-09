import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1100, height: 1500 } });
await page.goto("file:///D:/claude/worklog/design/icon-schemes.html");
await page.waitForTimeout(400);
await page.screenshot({ path: "D:/claude/.scratch/wl/icon-schemes.png", fullPage: true });
await browser.close();

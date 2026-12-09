import { expect, test } from "@playwright/test";

test("统计页空月显示 N/A、零值补 0", async ({ page }) => {
  await page.goto("/stats");
  await expect(page.getByText("N/A").first()).toBeVisible();
  await expect(page.getByText(/1\.1\s*·\s*SEMI认证/).first()).toBeVisible();
});

test("导出 ZIP 下载", async ({ page }) => {
  await page.goto("/export");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "导出 ZIP" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^worklog-export-\d{4}-\d{2}\.zip$/);
});

test("移动端视口可打开新建弹窗", async ({ browser }) => {
  const ctx = await browser.newContext({
    storageState: "tests/e2e/.auth/user.json",
    viewport: { width: 375, height: 800 },
  });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "工作台", exact: true })).toBeVisible();
  await page.keyboard.press("n");
  await expect(page.locator(".fixed.inset-0")).toBeVisible();
  await ctx.close();
});

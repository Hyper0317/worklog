import { expect, test } from "@playwright/test";

test("未登录访问被重定向到 /login", async ({ browser }) => {
  const ctx = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  });
  const page = await ctx.newPage();
  await page.goto("/records");
  await expect(page).toHaveURL(/\/login$/);
  await ctx.close();
});

test("新建工作：只填 3 个必填文本即可保存，显示编号", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("n");
  const modal = page.locator(".fixed.inset-0");
  await expect(modal).toBeVisible();
  await modal.getByRole("combobox").first().selectOption({ index: 1 });
  const stamp = String(Date.now());
  await modal.getByText("项目/事项 *").locator("..").locator("input").fill(`E2E事项${stamp}`);
  await page.locator("textarea").nth(0).fill("E2E 动作");
  await page.locator("textarea").nth(1).fill("E2E 结果");
  await modal.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText(/已保存 \d{8}-(11|21|23|24|32|POP|OTHER)-\d{3}/)).toBeVisible();
});

test("草稿恢复：输入后 Esc 关闭，重开内容仍在", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("n");
  await page.locator("textarea").nth(0).fill("未保存动作XYZ");
  await page.waitForTimeout(1000);
  page.once("dialog", (d) => d.accept());
  await page.keyboard.press("Escape");
  await expect(page.locator(".fixed.inset-0")).toHaveCount(0);
  await page.keyboard.press("n");
  await expect(page.locator(".fixed.inset-0")).toBeVisible();
  await expect(page.getByText("未保存草稿")).toBeVisible();
  await expect(page.locator("textarea").nth(0)).toHaveValue("未保存动作XYZ");
});

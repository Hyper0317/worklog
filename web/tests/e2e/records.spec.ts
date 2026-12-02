import { expect, test, type Page } from "@playwright/test";

async function createOne(page: Page, name: string) {
  await page.goto("/");
  await page.keyboard.press("n");
  const modal = page.locator(".fixed.inset-0");
  await modal.getByRole("combobox").first().selectOption({ index: 1 });
  await modal.getByText("项目/事项 *").locator("..").locator("input").fill(name);
  await page.locator("textarea").nth(0).fill("动作");
  await page.locator("textarea").nth(1).fill("结果");
  await modal.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText(/已保存/)).toBeVisible();
}

test("时间线搜索、详情、照片上传、删除与撤销", async ({ page }) => {
  const stamp = String(Date.now()).slice(-6);
  const name = `记录检索${stamp}`;
  await createOne(page, name);

  await page.goto("/records?range=all");
  await expect(page.getByText(name).first()).toBeVisible();

  // 搜索缩小结果
  await page.getByPlaceholder("搜索项目/内容/结果/影响").fill(stamp);
  await page.keyboard.press("Enter");
  await expect(page.getByText(name).first()).toBeVisible();

  // 部门/编号筛选（嵌入字段筛选映射为主线 id）
  await page.getByLabel("部门筛选").selectOption("POP");
  await expect(page.getByText(name)).toHaveCount(0);
  await page.getByLabel("部门筛选").selectOption("体系管理");
  await expect(page.getByText(name).first()).toBeVisible();
  await page.getByLabel("部门筛选").selectOption("");

  // 打开详情
  await page.getByText(name).first().click();
  const aside = page.locator(".fixed.inset-0 aside");
  await expect(aside).toContainText("动作");

  // 上传一张 PNG（浏览器内压缩为 WebP）
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  await aside.locator('input[type="file"]').setInputFiles({ name: "p.png", mimeType: "image/png", buffer: png });
  await expect(aside.getByAltText("工作照片")).toBeVisible({ timeout: 10000 });

  // 删除（确认）与撤销
  page.once("dialog", (d) => d.accept());
  await aside.getByRole("button", { name: "删除" }).click();
  await aside.getByRole("button", { name: "确认删除" }).click();
  await expect(page.getByRole("button", { name: "撤销" })).toBeVisible();
  await page.getByRole("button", { name: "撤销" }).click();
  await expect(page.getByText(name).first()).toBeVisible();
});

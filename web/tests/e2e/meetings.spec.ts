import { expect, test } from "@playwright/test";

test("会议粘贴导入：预览→追加→撤销批次", async ({ page }) => {
  await page.goto("/meetings");
  await page.waitForLoadState("networkidle");
  await page.locator('input[type="month"]').fill("2026-11");
  await page.locator("textarea").fill(
    "2026-11-03\t体系例会\tSEMI认证\t90\n11月5日\tPOP评审\tPOP\t1:30",
  );
  await page.getByRole("button", { name: "解析预览" }).click();
  await expect(page.getByText("有效行").locator("..")).toContainText("2");
  await page.getByText("追加（重复自动跳过）").locator("input").check();
  await page.getByRole("button", { name: "确认导入" }).click();
  await page.getByRole("button", { name: "我已确认，执行" }).click();
  await expect(page.getByText(/新增 2 行/)).toBeVisible();

  // 重复导入：2 行全部跳过
  await page.locator("textarea").fill(
    "2026-11-03\t体系例会\tSEMI认证\t90\n11月5日\tPOP评审\tPOP\t1:30",
  );
  await page.getByRole("button", { name: "解析预览" }).click();
  await page.getByRole("button", { name: "确认导入" }).click();
  await page.getByRole("button", { name: "我已确认，执行" }).click();
  await expect(page.getByText(/新增 0 行，重复跳过 2 行|重复跳过 2 行/)).toBeVisible();

  // 撤销
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "撤销本批" }).first().click();
  await expect(page.getByText("已撤销")).toBeVisible();
});

test("错误行阻止导入", async ({ page }) => {
  await page.goto("/meetings");
  await page.waitForLoadState("networkidle");
  await page.locator('input[type="month"]').fill("2026-11");
  await page.locator("textarea").fill("2026-11-03\t坏分类\t品质二部\t30");
  await page.getByRole("button", { name: "解析预览" }).click();
  await expect(page.getByText(/无法识别的二级分类/)).toBeVisible();
  await expect(page.getByRole("button", { name: "确认导入" })).toBeDisabled();
});

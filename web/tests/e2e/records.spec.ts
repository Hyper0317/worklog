import { expect, test, type Page } from "@playwright/test";
import { selectCustomOption } from "./helpers";

test("时间范围使用立体胶囊切换", async ({ page }) => {
  await page.goto("/records?range=all");
  const tabs = page.getByRole("tablist", { name: "工作记录时间范围" });
  await expect(tabs.getByRole("tab", { name: "全部" })).toHaveAttribute("aria-selected", "true");

  await tabs.getByRole("tab", { name: "本月" }).click();
  await expect(tabs.getByRole("tab", { name: "本月" })).toHaveAttribute("aria-selected", "true");
  await expect(tabs.getByRole("tab", { name: "全部" })).toHaveAttribute("aria-selected", "false");
});

test("时间范围切换会更新记录，快速切换不会被旧请求覆盖", async ({ page }) => {
  const name = `范围切换${String(Date.now()).slice(-6)}`;
  await page.goto("/");
  await page.keyboard.press("n");
  await selectCustomOption(page, "一级分类", { index: 0 });
  await selectCustomOption(page, "二级分类", { index: 0 });
  await page.getByRole("button", { name: "选择日期", exact: true }).click();
  const dateDialog = page.getByRole("dialog", { name: "选择日期", exact: true });
  await dateDialog.getByRole("button", { name: "1", exact: true }).click();
  const modal = page.locator(".fixed.inset-0");
  await modal.getByText("项目/事项 *").locator("..").locator("input").fill(name);
  await page.locator("textarea").nth(0).fill("范围切换动作");
  await page.locator("textarea").nth(1).fill("范围切换结果");
  await modal.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText(/已保存/)).toBeVisible();

  await page.goto("/records?range=today");
  const tabs = page.getByRole("tablist", { name: "工作记录时间范围" });
  await expect(page.getByText(name)).toHaveCount(0);

  await tabs.getByRole("tab", { name: "今天" }).click();
  await tabs.getByRole("tab", { name: "全部" }).click();
  await tabs.getByRole("tab", { name: "本月" }).click();
  await page.waitForTimeout(800);
  await expect(tabs.getByRole("tab", { name: "本月" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText(name).first()).toBeVisible();
});

async function createOne(page: Page, name: string) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "工作台", exact: true })).toBeVisible();
  await page.keyboard.press("n");
  const modal = page.locator(".fixed.inset-0");
  await selectCustomOption(page, "一级分类", { index: 0 });
  await selectCustomOption(page, "二级分类", { index: 0 });
  await modal.getByText("项目/事项 *").locator("..").locator("input").fill(name);
  await page.locator("textarea").nth(0).fill("动作");
  await page.locator("textarea").nth(1).fill("结果");
  await modal.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText(/已保存/)).toBeVisible();
}

test("同一天按显示编号降序排列", async ({ page }) => {
  const suffix = String(Date.now()).slice(-6);
  const earlier = `排序记录-先-${suffix}`;
  const later = `排序记录-后-${suffix}`;
  await createOne(page, earlier);
  await createOne(page, later);

  await page.goto("/records?range=today");
  const earlierCard = page.getByRole("button", { name: new RegExp(earlier) });
  const laterCard = page.getByRole("button", { name: new RegExp(later) });
  await expect(earlierCard).toBeVisible();
  await expect(laterCard).toBeVisible();

  const earlierBox = await earlierCard.boundingBox();
  const laterBox = await laterCard.boundingBox();
  expect(earlierBox).not.toBeNull();
  expect(laterBox).not.toBeNull();
  expect(laterBox!.y).toBeLessThan(earlierBox!.y);
});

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

  // 分类筛选：一级 POP 无该记录，切到体系可见
  await selectCustomOption(page, "一级分类筛选", { label: "POP" });
  await expect(page.getByText(name)).toHaveCount(0);
  await selectCustomOption(page, "一级分类筛选", { label: "体系" });
  await expect(page.getByText(name).first()).toBeVisible();
  await selectCustomOption(page, "一级分类筛选", { label: "全部一级" });

  // 打开详情
  await page.getByText(name).first().click();
  const aside = page.locator(".fixed.inset-0 aside");
  await expect(aside).toContainText("动作");
  await expect(aside).toHaveAttribute("data-record-drawer", "true");
  await expect(aside).toHaveCSS("animation-name", "drawerIn");

  // 上传一张 PNG（浏览器内压缩为 WebP）
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  await aside.locator('input[type="file"]').setInputFiles({ name: "p.png", mimeType: "image/png", buffer: png });
  await expect(aside.getByAltText("工作照片")).toBeVisible({ timeout: 10000 });

  // 删除（确认）与撤销
  page.once("dialog", (d) => d.accept());
  await aside.getByRole("button", { name: "删除", exact: true }).click();
  await aside.getByRole("button", { name: "确认删除" }).click();
  await expect(page.getByRole("button", { name: "撤销" })).toBeVisible();
  await page.getByRole("button", { name: "撤销" }).click();
  await expect(page.getByText(name).first()).toBeVisible();
});

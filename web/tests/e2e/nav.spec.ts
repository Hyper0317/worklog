import { expect, test } from "@playwright/test";

test("桌面端圆形导航支持选中、悬停微动和 Logo 返回首页", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/records");

  const radial = page.locator('[data-nav-mode="radial"]');
  await expect(radial).toBeVisible();
  await expect(radial.locator('[class*="wl-radial-ring"]')).toHaveCount(0);
  await expect(radial).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

  const logo = radial.getByRole("link", { name: "WorkLog", exact: true });
  const logoBox = await logo.boundingBox();
  expect(logoBox?.width).toBe(64);

  const home = radial.getByRole("link", { name: "工作台", exact: true });
  const homeLabel = radial.locator('[data-nav-label="工作台"]');
  const statsLabel = radial.locator('[data-nav-label="统计"]');
  await home.hover();
  await page.waitForTimeout(220);
  const homeLabelBox = await homeLabel.boundingBox();
  const statsLabelBox = await statsLabel.boundingBox();
  const homeBox = await home.boundingBox();
  const homeLabelGap = homeLabelBox!.x - (homeBox!.x + homeBox!.width);
  expect(homeLabelGap).toBeGreaterThanOrEqual(12);
  expect(homeLabelGap).toBeLessThan(14);
  expect(statsLabelBox!.x).toBeGreaterThan(homeLabelBox!.x);

  const records = radial.getByRole("link", { name: "工作记录", exact: true });
  await expect(records).toHaveAttribute("aria-current", "page");
  await expect(records).toHaveAttribute("data-active", "true");

  const label = radial.locator('[data-nav-label="工作记录"]');
  await expect(label).toHaveCSS("opacity", "0");
  await records.hover();
  await expect(label).toHaveCSS("opacity", "1");
  await page.waitForTimeout(220);
  const hoveredBox = await records.boundingBox();
  expect(hoveredBox?.width).toBeGreaterThan(44);
  await logo.hover();
  await page.waitForTimeout(220);
  const hoveredLogoBox = await logo.boundingBox();
  expect(hoveredLogoBox?.width).toBeGreaterThan(64);
  expect(hoveredLogoBox!.y).toBeLessThan(logoBox!.y);
  await page.mouse.move(700, 450);
  await expect(label).toHaveCSS("opacity", "0");

  await records.click();
  await page.waitForURL(/\/records\/?$/);
  await page.mouse.move(700, 450);
  await expect(label).toHaveCSS("opacity", "0");

  await records.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(label).toHaveCSS("opacity", "1");

  await logo.click();
  await expect(page).toHaveURL("http://localhost:3100/");
});

test("移动端继续使用原竖向导航", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/records");

  await expect(page.locator('[data-nav-mode="legacy"]')).toBeVisible();
  await expect(page.locator('[data-nav-mode="radial"]')).toBeHidden();
});

test("上下端点标签沿半径外移且不遮挡相邻按钮", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/records");
  const radial = page.locator('[data-nav-mode="radial"]');

  const home = radial.getByRole("link", { name: "工作台", exact: true });
  const records = radial.getByRole("link", { name: "工作记录", exact: true });
  await home.hover();
  await page.waitForTimeout(220);
  const homeLabel = await radial.locator('[data-nav-label="工作台"]').boundingBox();
  const recordsBox = await records.boundingBox();

  const settings = radial.getByRole("link", { name: "设置", exact: true });
  const exportButton = radial.getByRole("link", { name: "同步导出", exact: true });
  await settings.hover();
  await page.waitForTimeout(220);
  const settingsLabel = await radial.locator('[data-nav-label="设置"]').boundingBox();
  const exportBox = await exportButton.boundingBox();

  expect(homeLabel!.y + homeLabel!.height).toBeLessThan(recordsBox!.y);
  expect(settingsLabel!.y).toBeGreaterThan(exportBox!.y + exportBox!.height);
});

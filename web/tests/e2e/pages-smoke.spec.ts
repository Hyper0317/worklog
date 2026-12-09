import { expect, test } from "@playwright/test";
import { createTempUser, selectCustomOption } from "./helpers";

const BASE = "https://hyper0317.github.io/worklog";

test("GitHub Pages 登录、保存记录并进入工作记录", async ({ page, request }) => {
  const { email, password } = await createTempUser(request);

  await page.goto(`${BASE}/login/`);
  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码").fill(password);
  await page.getByRole("button", { name: "登录" }).click();
  await page.waitForURL(`${BASE}/`);

  await expect(page.getByRole("heading", { name: "工作台", exact: true })).toBeVisible();

  await page.keyboard.press("n");
  const modal = page.locator(".fixed.inset-0");
  await expect(modal).toBeVisible();
  await selectCustomOption(page, "一级分类", { index: 0 });
  await selectCustomOption(page, "二级分类", { index: 0 });
  await modal.getByText("项目/事项 *").locator("..").locator("input").fill(`Pages保存${Date.now()}`);
  await page.locator("textarea").nth(0).fill("公网保存动作");
  await page.locator("textarea").nth(1).fill("公网保存结果");
  await modal.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText(/已保存 \d{8}/)).toBeVisible();
  await expect(page).toHaveURL(`${BASE}/`);

  await page.goto(`${BASE}/records/`);
  await expect(page.getByRole("heading", { name: "工作记录", exact: true })).toBeVisible();
});

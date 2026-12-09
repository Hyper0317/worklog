import { expect, test } from "@playwright/test";
import { createTempUser } from "./helpers";

const BASE = "https://hyper0317.github.io/worklog";

test("GitHub Pages 登录并进入工作记录", async ({ page, request }) => {
  const { email, password } = await createTempUser(request);

  await page.goto(`${BASE}/login/`);
  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码").fill(password);
  await page.getByRole("button", { name: "登录" }).click();
  await page.waitForURL(`${BASE}/`);

  await expect(page.getByRole("heading", { name: "工作台", exact: true })).toBeVisible();
  await page.goto(`${BASE}/records/`);
  await expect(page.getByRole("heading", { name: "工作记录", exact: true })).toBeVisible();
});

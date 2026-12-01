import { expect, test as setup } from "@playwright/test";
import { createTempUser } from "./helpers";

const AUTH_FILE = "tests/e2e/.auth/user.json";

setup("创建临时用户并登录", async ({ page, request }) => {
  const { email, password } = await createTempUser(request);

  await page.goto("/login");
  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码").fill(password);
  await page.getByRole("button", { name: "登录" }).click();
  await page.waitForURL("/");
  await page.context().storageState({ path: AUTH_FILE });
});

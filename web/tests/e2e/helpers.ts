import type { APIRequestContext, Page } from "@playwright/test";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SVC = process.env.WL_SERVICE_KEY!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export async function selectCustomOption(
  page: Page,
  comboboxName: string,
  option: { label: string } | { index: number },
) {
  await page.getByRole("combobox", { name: comboboxName, exact: true }).click();
  const listbox = page.getByRole("listbox", { name: comboboxName, exact: true });
  const item = "label" in option
    ? listbox.getByRole("option", { name: option.label, exact: true })
    : listbox.getByRole("option").nth(option.index);
  await item.click();
}

export async function createTempUser(request: APIRequestContext) {
  const email = `wle2e-${Date.now()}@126.com`;
  const password = "E2eTest12345!";
  const res = await request.post(`${URL}/auth/v1/admin/users`, {
    headers: { apikey: SVC, Authorization: `Bearer ${SVC}` },
    data: { email, password, email_confirm: true },
  });
  if (!res.ok()) throw new Error(`create user failed: ${await res.text()}`);

  // 用该用户身份初始化默认分类
  const login = await request.post(`${URL}/auth/v1/token?grant_type=password`, {
    headers: { apikey: ANON, "Content-Type": "application/json" },
    data: { email, password },
  });
  const { access_token } = await login.json();
  await request.post(`${URL}/rest/v1/rpc/fn_seed_default_categories`, {
    headers: { apikey: ANON, Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
    data: {},
  });

  return { email, password };
}

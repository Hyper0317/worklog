import type { APIRequestContext } from "@playwright/test";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SVC = process.env.WL_SERVICE_KEY!;

let email = "";

export async function createTempUser(request: APIRequestContext) {
  email = `wle2e-${Date.now()}@126.com`;
  const password = "E2eTest12345!";
  const res = await request.post(`${URL}/auth/v1/admin/users`, {
    headers: { apikey: SVC, Authorization: `Bearer ${SVC}` },
    data: { email, password, email_confirm: true },
  });
  if (!res.ok()) throw new Error(`create user failed: ${await res.text()}`);
  return { email, password };
}

// 所有 E2E 测试共享该临时用户邮箱（setup 中创建）
export function tempUserEmail() {
  return email;
}

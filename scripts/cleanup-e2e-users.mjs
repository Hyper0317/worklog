// 删除临时用户的 Storage 对象与账号本身
import { readFileSync } from "node:fs";
const url = readFileSync("D:/claude/.secrets/wl-url.txt", "utf8").trim();
const svc = readFileSync("D:/claude/.secrets/wl-service-key.txt", "utf8").trim();
const h = { apikey: svc, Authorization: `Bearer ${svc}` };

const { users } = await (await fetch(`${url}/auth/v1/admin/users?per_page=200`, { headers: h })).json();
const targets = users.filter((u) => /^wle2e-|^wluitest-/.test(u.email ?? ""));
for (const u of targets) {
  // 递归收集该用户前缀下全部对象
  const found = [];
  async function walk(prefix) {
    const list = await (await fetch(`${url}/storage/v1/object/list/wl-photos`, {
      method: "POST", headers: { ...h, "Content-Type": "application/json" },
      body: JSON.stringify({ prefix, limit: 100 }),
    })).json();
    for (const item of list ?? []) {
      const path = prefix + item.name;
      if (item.id) found.push(path);
      else await walk(path + "/");
    }
  }
  await walk(`${u.id}/`);
  if (found.length) {
    await fetch(`${url}/storage/v1/object/wl-photos`, {
      method: "DELETE", headers: { ...h, "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: found }),
    });
  }
  await fetch(`${url}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: h });
  console.log("deleted user", u.email, "photos", found.length);
}
console.log("done", targets.length);

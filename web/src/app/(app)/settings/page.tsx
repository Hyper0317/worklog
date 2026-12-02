import { headers } from "next/headers";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const email = (await headers()).get("x-wl-user-email") ?? "";

  return (
    <div className="max-w-xl space-y-5">
      <h1 className="text-lg font-semibold">设置</h1>
      <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm">
        <h2 className="font-medium">账号</h2>
        <p className="text-slate-600">登录邮箱：{email}</p>
        <p className="text-xs text-slate-400">
          单账号系统，不支持自助注册和找回密码；如需重置密码请联系系统维护人。
        </p>
      </section>
      <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm">
        <h2 className="font-medium">数据</h2>
        <p className="text-slate-600">
          数据存储于独立 Supabase 项目（Singapore），照片为私有桶，通过短期签名链接访问。
        </p>
        <p className="text-xs text-slate-400">
          建议每月在「同步导出」页导出一次 ZIP 作为本地备份；删除记录会同时删除其照片。
        </p>
      </section>
    </div>
  );
}

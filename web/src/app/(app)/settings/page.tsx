"use client";

import CategoryManager from "@/components/settings/CategoryManager";
import { useAuthEmail } from "@/components/auth/AuthProvider";

export default function SettingsPage() {
  const email = useAuthEmail();

  return (
    <div className="max-w-2xl space-y-5">
      <h1 className="text-[22px] font-bold tracking-[-0.4px]">设置</h1>
      <section className="space-y-2 wl-card-panel p-5 text-sm">
        <h2 className="font-medium">账号</h2>
        <p className="text-ink-secondary">登录邮箱：{email}</p>
        <p className="text-xs text-ink-light">
          单账号系统，不支持自助注册和找回密码；如需重置密码请联系系统维护人。
        </p>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-medium">分类管理</h2>
          <p className="text-xs text-ink-light">
            一级：体系 / POP / 其他；二级挂在一级下，可带汇报编码（如 1.1）。
          </p>
        </div>
        <CategoryManager />
      </section>
    </div>
  );
}

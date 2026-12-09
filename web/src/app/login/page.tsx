"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Icon } from "@/components/Icon";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session?.user) router.replace("/");
      else setChecking(false);
    });
    return () => {
      active = false;
    };
  }, [router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setSubmitting(false);
    if (error) {
      setError("邮箱或密码错误");
      return;
    }
    router.replace("/");
  }

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas text-sm text-ink-light">
        正在验证登录状态…
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-sm">
        <div className="mb-7 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-card bg-brand text-white shadow-panel">
            <Icon name="records" size={28} />
          </div>
          <h1 className="text-[22px] font-bold tracking-[-0.4px]">WorkLog</h1>
          <p className="mt-1 text-sm text-ink-secondary">先记录事实，再补结果与影响</p>
        </div>

        <form onSubmit={onSubmit} className="wl-card space-y-4 p-6">
          <label className="block">
            <span className="wl-label">邮箱</span>
            <input
              type="email"
              required
              autoComplete="username"
              className="wl-input"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="wl-label">密码</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              className="wl-input"
              placeholder="请输入密码"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && (
            <p className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>
          )}
          <button type="submit" className="wl-btn-primary w-full" disabled={submitting}>
            {submitting ? "登录中…" : "登录"}
          </button>
        </form>
        <p className="mt-5 text-center text-xs text-ink-light">
          单账号系统 · 数据仅本人可见
        </p>
      </div>
    </main>
  );
}

"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const NAV = [
  { href: "/", label: "工作台" },
  { href: "/records", label: "工作记录" },
  { href: "/meetings", label: "会议记录" },
  { href: "/stats", label: "月度统计" },
  { href: "/export", label: "同步导出" },
  { href: "/settings", label: "设置" },
];

export default function Nav({ email }: { email: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <aside className="flex w-44 shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="px-4 py-4 text-lg font-semibold">WorkLog</div>
      <nav className="flex-1 space-y-0.5 px-2">
        {NAV.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`block rounded-lg px-3 py-2 text-sm ${
                active
                  ? "bg-slate-900 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-slate-200 p-3">
        <div className="truncate text-xs text-slate-500" title={email}>
          {email}
        </div>
        <button
          onClick={signOut}
          className="mt-1 text-xs text-slate-500 hover:text-slate-900"
        >
          退出登录
        </button>
      </div>
    </aside>
  );
}

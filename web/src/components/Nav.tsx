"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Icon, type IconName } from "@/components/Icon";
import { RadialNav } from "@/components/RadialNav";

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "工作台", icon: "home" },
  { href: "/records", label: "工作记录", icon: "records" },
  { href: "/meetings", label: "会议记录", icon: "meetings" },
  { href: "/stats", label: "统计", icon: "stats" },
  { href: "/export", label: "同步导出", icon: "export" },
  { href: "/settings", label: "设置", icon: "settings" },
];

export default function Nav({ email }: { email: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <>
    <aside data-nav-mode="legacy" className="flex w-56 shrink-0 flex-col border-r border-line bg-card md:hidden">
      <div className="flex items-center gap-2.5 px-5 pb-5 pt-6">
        <div className="flex h-9 w-9 items-center justify-center rounded-panel bg-brand text-white shadow-soft">
          <Icon name="records" size={18} />
        </div>
        <div className="leading-tight">
          <div className="text-[15px] font-bold tracking-[-0.2px]">WorkLog</div>
          <div className="text-[11px] text-ink-light">工作证据库</div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3">
        {NAV.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-2.5 rounded-panel px-3.5 py-2.5 text-sm font-medium transition-all duration-200 ${
                active
                  ? "bg-brand-50 font-semibold text-brand"
                  : "text-ink-secondary hover:bg-black/[0.03] hover:text-ink"
              }`}
            >
              <Icon name={item.icon} size={18} className="shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-line p-3">
        <div className="truncate px-2 pb-1 text-[11px] text-ink-light" title={email}>
          {email}
        </div>
        <button
          onClick={signOut}
          className="flex w-full items-center gap-2 rounded-panel px-3 py-2 text-left text-[13px] text-ink-secondary transition-colors hover:bg-black/[0.03]"
        >
          <Icon name="logout" size={15} />
          退出登录
        </button>
      </div>
    </aside>
    <RadialNav email={email} onSignOut={() => void signOut()} />
    </>
  );
}

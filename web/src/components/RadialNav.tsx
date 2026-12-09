"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/Icon";

const ITEMS: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "工作台", icon: "home" },
  { href: "/records", label: "工作记录", icon: "records" },
  { href: "/meetings", label: "会议记录", icon: "meetings" },
  { href: "/stats", label: "统计", icon: "stats" },
  { href: "/export", label: "同步导出", icon: "export" },
  { href: "/settings", label: "设置", icon: "settings" },
];

const ANGLES = [-75, -45, -15, 15, 45, 75] as const;
const CENTER_X = 16;
const RADIUS = 136;
const ORB_SIZE = 44;
const ORB_HOVER_SCALE = 1.06;
const LABEL_GAP = 12;

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

function offset(angle: number) {
  const radians = (angle * Math.PI) / 180;
  return {
    x: Math.cos(radians) * RADIUS,
    y: Math.sin(radians) * RADIUS,
  };
}

function labelOffset(angle: number) {
  const radians = (angle * Math.PI) / 180;
  const outward = (ORB_SIZE * ORB_HOVER_SCALE) / 2 + LABEL_GAP;
  return {
    x: Math.max(Math.cos(radians) * outward, outward),
    y: Math.sin(radians) * outward,
  };
}

export function RadialNav({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const pathname = usePathname();

  return (
    <aside
      data-nav-mode="radial"
      className="relative z-20 hidden w-56 shrink-0 overflow-visible md:sticky md:top-0 md:flex md:h-screen md:self-start md:flex-col"
    >
      <div className="group pointer-events-none absolute inset-0 z-10">
        <Link
          href="/"
          aria-label="WorkLog"
          className="wl-nav-logo pointer-events-auto absolute left-[4px] flex h-16 w-16 items-center justify-center rounded-full"
          style={{ top: "calc(50% - 32px)" }}
        >
          <Icon name="records" size={24} />
        </Link>
        <span
          aria-hidden="true"
          data-nav-label="WorkLog"
          className="wl-nav-label pointer-events-none absolute left-[76px] top-1/2 -translate-y-1/2 -translate-x-1.5 opacity-0 group-hover:translate-x-0 group-hover:opacity-100 group-has-[:focus-visible]:translate-x-0 group-has-[:focus-visible]:opacity-100"
        >
          WorkLog
        </span>
      </div>

      <nav aria-label="主导航" className="pointer-events-none absolute inset-0 z-10">
        {ITEMS.map((item, index) => {
          const angle = ANGLES[index]!;
          const { x, y } = offset(angle);
          const label = labelOffset(angle);
          const active = isActive(pathname, item.href);
          return (
            <div key={item.href} className="group pointer-events-none absolute inset-0">
              <Link
                href={item.href}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                data-nav-item={item.href}
                data-active={active ? "true" : "false"}
                className="wl-nav-orb pointer-events-auto absolute flex items-center justify-center rounded-full"
                style={{
                  left: `${CENTER_X + x - ORB_SIZE / 2}px`,
                  top: `calc(50% + ${y - ORB_SIZE / 2}px)`,
                  width: ORB_SIZE,
                  height: ORB_SIZE,
                }}
              >
                <Icon name={item.icon} size={18} />
              </Link>
              <span
                aria-hidden="true"
                data-nav-label={item.label}
                className="wl-nav-label pointer-events-none absolute -translate-y-1/2 -translate-x-1.5 whitespace-nowrap opacity-0 group-hover:translate-x-0 group-hover:opacity-100 group-has-[:focus-visible]:translate-x-0 group-has-[:focus-visible]:opacity-100"
                style={{
                  left: `${CENTER_X + x + label.x}px`,
                  top: `calc(50% + ${y + label.y - 2}px)`,
                }}
              >
                {item.label}
              </span>
            </div>
          );
        })}
      </nav>

      <div className="wl-nav-account absolute bottom-4 left-3 right-3 rounded-panel p-3">
        <div className="truncate px-1 pb-2 text-[11px] text-ink-light" title={email}>
          {email}
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="flex w-full items-center gap-2 rounded-full px-2 py-1.5 text-left text-[13px] text-ink-secondary transition-colors hover:bg-white/50 hover:text-ink"
        >
          <Icon name="logout" size={15} />
          退出登录
        </button>
      </div>
    </aside>
  );
}

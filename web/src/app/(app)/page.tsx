"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { todayBeijing } from "@/lib/domain/dates";
import { currentMonth, isoWeekRange } from "@/lib/domain/periods";
import { monthRange } from "@/lib/domain/dates";
import { inclusiveMonthEnd, type Stats } from "@/lib/db/stats";
import { Icon } from "@/components/Icon";

type Recent = {
  id: string;
  display_id: string;
  work_date: string;
  project_name: string;
  status: string;
  highlight_level: string;
};

export default function DashboardPage() {
  const supabase = createClient();
  const today = todayBeijing();
  const [weekStart, weekEnd] = useMemo(() => isoWeekRange(today), [today]);
  const month = currentMonth();
  const [monthFirst] = monthRange(month);
  const monthLast = inclusiveMonthEnd(monthFirst);

  const [todayCount, setTodayCount] = useState<number | null>(null);
  const [weekMeet, setWeekMeet] = useState<{ count: number; minutes: number } | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [imported, setImported] = useState<boolean | null>(null);
  const [recent, setRecent] = useState<Recent[]>([]);

  useEffect(() => {
    void Promise.all([
      supabase
        .from("wl_work_records")
        .select("id", { count: "exact", head: true })
        .eq("work_date", today)
        .is("archived_at", null),
      supabase
        .from("wl_meetings")
        .select("duration_minutes", { count: "exact" })
        .gte("meeting_date", weekStart)
        .lte("meeting_date", weekEnd)
        .is("archived_at", null),
      supabase.rpc("fn_wl_get_stats", { p_from: monthFirst, p_to: monthLast }),
      supabase
        .from("wl_meeting_imports")
        .select("id")
        .eq("target_month", monthFirst)
        .eq("status", "active")
        .limit(1),
      supabase
        .from("wl_work_records")
        .select("id,display_id,work_date,project_name,status,highlight_level,category_id")
        .is("archived_at", null)
        .order("created_at", { ascending: false })
        .limit(5),
    ]).then(([t, w, s, i, r]) => {
      setTodayCount(t.count ?? 0);
      setWeekMeet({
        count: w.count ?? 0,
        minutes: (w.data ?? []).reduce((sum, m) => sum + (m.duration_minutes ?? 0), 0),
      });
      setStats(s.data as Stats);
      setImported((i.data?.length ?? 0) > 0);
      setRecent((r.data ?? []) as Recent[]);
    });
  }, [supabase, today, weekStart, weekEnd, monthFirst, monthLast]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.4px]">工作台</h1>
          <p className="mt-0.5 text-[13px] text-ink-secondary">{today}</p>
        </div>
        <button
          onClick={() => window.dispatchEvent(new CustomEvent("wl:new-work"))}
          className="wl-btn-primary"
        >
          <Icon name="plus" size={16} /> 新建工作
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card label="今日工作记录" value={todayCount} />
        <Card
          label="本周会议"
          value={weekMeet ? `${weekMeet.count} 场 / ${(weekMeet.minutes / 60).toFixed(1)} 小时` : null}
        />
        <Card label="本月重点成果" value={stats?.highlight_key ?? null} />
        <Card label="本月核心成果" value={stats?.highlight_core ?? null} />
      </div>

      <div className="wl-card-panel px-5 py-4 text-sm">
        {imported === null ? (
          <span className="text-ink-light">加载中…</span>
        ) : imported ? (
          <span className="flex items-center gap-2 text-success">
            <span className="h-2 w-2 rounded-full bg-success" />
            本月会议数据已导入
          </span>
        ) : (
          <span className="text-ink-secondary">
            本月会议数据尚未导入，{" "}
            <Link href="/meetings" className="font-semibold text-brand hover:underline">
              去导入
            </Link>
          </span>
        )}
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-ink-secondary">最近 5 条记录</h2>
        <div className="space-y-2.5">
          {recent.length === 0 && (
            <div className="wl-card-panel px-5 py-10 text-center">
              <div className="mb-2 flex justify-center text-ink-light">
                <Icon name="records" size={36} strokeWidth={1.2} />
              </div>
              <p className="text-sm text-ink-light">还没有记录，按 N 或点击右上角新建</p>
            </div>
          )}
          {recent.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between rounded-panel border border-line bg-card px-4 py-3 shadow-soft transition-shadow hover:shadow-panel"
            >
              <div className="min-w-0">
                <span className="font-mono text-xs text-ink-light">{r.display_id}</span>
                <span className="ml-2 truncate font-medium">{r.project_name}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2 text-xs">
                {r.highlight_level === "核心成果" && <span className="wl-badge-rose">核心成果</span>}
                {r.highlight_level === "重点" && <span className="wl-badge-amber">重点</span>}
                <StatusPill status={r.status} />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    已完成: "wl-badge-success",
    推进中: "wl-badge-brand",
    待审核: "wl-badge-warning",
    暂停: "wl-badge-neutral",
    取消: "wl-badge-danger",
    未开始: "wl-badge-neutral",
  };
  return <span className={map[status] ?? "wl-badge-neutral"}>{status}</span>;
}

function Card({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="wl-card p-4">
      <div className="text-[13px] text-ink-secondary">{label}</div>
      <div className="mt-1.5 text-[26px] font-bold leading-none tracking-[-0.5px]">
        {value ?? <span className="text-black/15">–</span>}
      </div>
    </div>
  );
}

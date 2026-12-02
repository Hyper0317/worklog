"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { todayBeijing } from "@/lib/domain/dates";
import { currentMonth, isoWeekRange } from "@/lib/domain/periods";
import { monthRange } from "@/lib/domain/dates";
import { inclusiveMonthEnd, type Stats } from "@/lib/db/stats";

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
        .select("id,display_id,work_date,project_name,status,highlight_level")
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
      <h1 className="text-lg font-semibold">工作台</h1>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card label="今日工作记录" value={todayCount} />
        <Card
          label="本周会议"
          value={weekMeet ? `${weekMeet.count} 场 / ${(weekMeet.minutes / 60).toFixed(1)} 小时` : null}
        />
        <Card label="本月重点成果（含核心）" value={stats?.highlight_key ?? null} />
        <Card label="本月核心成果" value={stats?.highlight_core ?? null} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
        {imported === null ? (
          <span className="text-slate-400">加载中…</span>
        ) : imported ? (
          <span className="text-emerald-700">本月会议数据已导入</span>
        ) : (
          <span className="text-slate-500">
            本月会议数据尚未导入，{" "}
            <Link href="/meetings" className="text-slate-900 underline">
              去导入
            </Link>
          </span>
        )}
      </div>

      <section>
        <h2 className="mb-2 text-sm font-medium text-slate-600">最近 5 条记录</h2>
        <div className="space-y-2">
          {recent.length === 0 && (
            <p className="text-sm text-slate-400">还没有记录，按 N 新建第一条。</p>
          )}
          {recent.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm"
            >
              <div className="min-w-0">
                <span className="font-mono text-xs text-slate-500">{r.display_id}</span>
                <span className="ml-2 truncate">{r.project_name}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2 text-xs text-slate-500">
                {r.highlight_level !== "一般" && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">
                    {r.highlight_level}
                  </span>
                )}
                <span>{r.status}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Card({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value ?? <span className="text-slate-300">–</span>}</div>
    </div>
  );
}

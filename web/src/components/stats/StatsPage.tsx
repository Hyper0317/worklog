"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { monthRange, quarterRange, yearRange } from "@/lib/domain/dates";
import { currentMonth } from "@/lib/domain/periods";
import type { Stats } from "@/lib/db/stats";

type Granularity = "month" | "quarter" | "year";

export default function StatsPage() {
  const supabase = createClient();
  const now = new Date();
  const [gran, setGran] = useState<Granularity>("month");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(currentMonth());
  const [quarter, setQuarter] = useState<1 | 2 | 3 | 4>(
    (Math.floor(now.getMonth() / 3) + 1) as 1 | 2 | 3 | 4,
  );
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [from, to, label] = useMemo<[string, string, string]>(() => {
    if (gran === "month") {
      const [f, ex] = monthRange(month);
      const [y, m] = f.split("-");
      const last = new Date(Date.UTC(Number(y), Number(m), 0))
        .toISOString()
        .slice(0, 10);
      return [f, last, `${f.slice(0, 7)}（${f} ~ ${last}）`];
    }
    if (gran === "quarter") {
      const [f, ex] = quarterRange(year, quarter);
      const [y, m] = ex.split("-").map(Number) as [number, number];
      return [f, new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10), `${year} 年 Q${quarter}`];
    }
    const [f, ex] = yearRange(year);
    return [f, `${year}-12-31`, `${year} 年`];
  }, [gran, month, quarter, year]);

  useEffect(() => {
    supabase
      .rpc("fn_wl_get_stats", { p_from: from, p_to: to })
      .then(({ data, error }) => {
        if (error) setError(error.message);
        else setStats(data as Stats);
      });
  }, [supabase, from, to]);

  return (
    <div className="space-y-5">
      <h1 className="text-lg font-semibold">统计</h1>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <div className="flex overflow-hidden rounded-lg border border-slate-300">
          {([
            ["month", "月"],
            ["quarter", "季度"],
            ["year", "年"],
          ] as const).map(([key, l]) => (
            <button
              key={key}
              onClick={() => setGran(key)}
              className={`px-3 py-1.5 ${gran === key ? "bg-slate-900 text-white" : "bg-white"}`}
            >
              {l}
            </button>
          ))}
        </div>
        <select className="rounded-lg border border-slate-300 px-2 py-1.5" value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {[0, -1, -2].map((d) => {
            const y = now.getFullYear() + d;
            return <option key={y} value={y}>{y} 年</option>;
          })}
        </select>
        {gran === "quarter" && (
          <select className="rounded-lg border border-slate-300 px-2 py-1.5" value={quarter} onChange={(e) => setQuarter(Number(e.target.value) as 1|2|3|4)}>
            {[1, 2, 3, 4].map((q) => <option key={q} value={q}>Q{q}</option>)}
          </select>
        )}
        {gran === "month" && (
          <input type="month" className="rounded-lg border border-slate-300 px-2 py-1.5" value={month} onChange={(e) => setMonth(e.target.value)} />
        )}
        <span className="text-xs text-slate-400">{label}</span>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {stats && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Card label="工作记录（含取消）" value={stats.work_total} sub={`取消 ${stats.work_cancelled} · 完成 ${stats.work_completed}`} />
            <Card label="重点成果（含核心）" value={stats.highlight_key} />
            <Card label="核心成果" value={stats.highlight_core} />
            <Card
              label="每 10 会议小时核心成果"
              value={stats.core_per_10h === null ? "N/A" : stats.core_per_10h}
            />
            <Card label="会议次数" value={stats.meetings_count} />
            <Card label="会议总时长（小时）" value={(stats.meetings_minutes / 60).toFixed(1)} />
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="mb-3 text-sm font-medium">部门会议占比（按时长）</h2>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500">
                <tr><th className="py-1">部门</th><th>次数</th><th>分钟</th><th>占比</th></tr>
              </thead>
              <tbody>
                {stats.meetings_by_department.map((d) => (
                  <tr key={d.department} className="border-t border-slate-100">
                    <td className="py-1.5">{d.department}</td>
                    <td>{d.count}</td>
                    <td>{d.minutes}</td>
                    <td>{d.share}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-slate-400">占比经四舍五入，合计可能非 100%。</p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="mb-3 text-sm font-medium">按固定编号</h2>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500">
                <tr><th className="py-1">编号</th><th>记录</th><th>完成</th><th>重点</th><th>核心</th></tr>
              </thead>
              <tbody>
                {stats.by_workstream.map((w) => (
                  <tr key={w.code} className="border-t border-slate-100">
                    <td className="py-1.5 font-mono text-xs">{w.code}</td>
                    <td>{w.work_total}</td>
                    <td>{w.work_completed}</td>
                    <td>{w.highlight_key}</td>
                    <td>{w.highlight_core}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}

function Card({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-400">{sub}</div>}
    </div>
  );
}

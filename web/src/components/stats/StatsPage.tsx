"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { monthRange, quarterRange } from "@/lib/domain/dates";
import { currentMonth } from "@/lib/domain/periods";
import type { Stats } from "@/lib/db/stats";
import { Select } from "@/components/Select";
import { SegmentedControl } from "@/components/SegmentedControl";

type Granularity = "month" | "quarter" | "year";
const GRANULARITY_OPTIONS = [
  { value: "month", label: "月" },
  { value: "quarter", label: "季度" },
  { value: "year", label: "年" },
] as const;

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
      const [f] = monthRange(month);
      const [y, m] = f.split("-").map(Number) as [number, number];
      return [f, new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10), `${f.slice(0, 7)}`];
    }
    if (gran === "quarter") {
      const [f, ex] = quarterRange(year, quarter);
      const [y, m] = ex.split("-").map(Number) as [number, number];
      return [f, new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10), `${year} 年 Q${quarter}`];
    }
    return [`${year}-01-01`, `${year}-12-31`, `${year} 年`];
  }, [gran, month, quarter, year]);

  useEffect(() => {
    supabase.rpc("fn_wl_get_stats", { p_from: from, p_to: to }).then(({ data, error }) => {
      if (error) setError(error.message);
      else setStats(data as Stats);
    });
  }, [supabase, from, to]);

  return (
    <div className="space-y-5">
      <h1 className="text-[22px] font-bold tracking-[-0.4px]">统计</h1>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <SegmentedControl
          ariaLabel="统计周期"
          size="sm"
          value={gran}
          options={GRANULARITY_OPTIONS}
          onChange={setGran}
          className="w-[180px]"
        />
        <div className="w-28">
          <Select size="sm" pill value={String(year)}
            options={[0, -1, -2].map((d) => {
              const y = now.getFullYear() + d;
              return { value: String(y), label: `${y} 年` };
            })}
            onChange={(v) => setYear(Number(v))} />
        </div>
        {gran === "quarter" && (
          <div className="w-20">
            <Select size="sm" pill value={String(quarter)}
              options={[1, 2, 3, 4].map((q) => ({ value: String(q), label: `Q${q}` }))}
              onChange={(v) => setQuarter(Number(v) as 1 | 2 | 3 | 4)} />
          </div>
        )}
        {gran === "month" && (
          <input type="month" className="rounded-panel border border-line bg-white px-2.5 py-2 text-sm outline-none focus:border-brand"
            value={month} onChange={(e) => setMonth(e.target.value)} />
        )}
        <span className="text-xs text-ink-light">{label}</span>
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}
      {stats && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Card label="工作记录（含取消）" value={stats.work_total}
              sub={`取消 ${stats.work_cancelled} · 完成 ${stats.work_completed}`} />
            <Card label="重点成果（含核心）" value={stats.highlight_key} />
            <Card label="核心成果" value={stats.highlight_core} />
            <Card label="每 10 会议小时核心成果"
              value={stats.core_per_10h === null ? "N/A" : stats.core_per_10h} />
            <Card label="会议次数" value={stats.meetings_count} />
            <Card label="会议总时长（小时）" value={(stats.meetings_minutes / 60).toFixed(1)} />
          </div>

          <section className="rounded-card border border-line bg-white p-4">
            <h2 className="mb-3 text-sm font-medium">按一级分类的会议占比（时长）</h2>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-ink-secondary">
                <tr><th className="py-1">分类</th><th>次数</th><th>分钟</th><th>占比</th></tr>
              </thead>
              <tbody>
                {stats.meetings_by_l1.map((d) => (
                  <tr key={d.category} className="border-t border-line">
                    <td className="py-1.5">{d.category}</td>
                    <td>{d.count}</td><td>{d.minutes}</td><td>{d.share}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-ink-light">占比经四舍五入，合计可能非 100%。</p>
          </section>

          <section className="rounded-card border border-line bg-white p-4">
            <h2 className="mb-3 text-sm font-medium">按二级分类的工作</h2>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-ink-secondary">
                <tr><th className="py-1">一级</th><th>二级</th><th>记录</th><th>完成</th><th>重点</th><th>核心</th></tr>
              </thead>
              <tbody>
                {stats.by_category.map((c, i) => (
                  <tr key={`${c.l2_code ?? c.l2_name}-${i}`} className="border-t border-line">
                    <td className="py-1.5 text-ink-secondary">{c.l1_name}</td>
                    <td>{c.l2_code ? `${c.l2_code} · ` : ""}{c.l2_name}</td>
                    <td>{c.work_total}</td><td>{c.work_completed}</td>
                    <td>{c.highlight_key}</td><td>{c.highlight_core}</td>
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
    <div className="rounded-card border border-line bg-white p-4">
      <div className="text-sm text-ink-secondary">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-ink-light">{sub}</div>}
    </div>
  );
}

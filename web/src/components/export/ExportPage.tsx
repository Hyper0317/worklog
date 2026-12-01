"use client";

import { useState } from "react";
import { monthRange, quarterRange } from "@/lib/domain/dates";
import { currentMonth } from "@/lib/domain/periods";
import { buildExport, downloadBlob, type ExportRange } from "@/lib/export/buildExport";

type Granularity = "month" | "quarter" | "year";

export default function ExportPage() {
  const now = new Date();
  const [gran, setGran] = useState<Granularity>("month");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(currentMonth());
  const [quarter, setQuarter] = useState<1 | 2 | 3 | 4>(
    (Math.floor(now.getMonth() / 3) + 1) as 1 | 2 | 3 | 4,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resolveRange(): ExportRange {
    if (gran === "month") {
      const [first, exclusive] = monthRange(month);
      const [y, m] = first.split("-").map(Number) as [number, number];
      const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
      return { kind: "month", label: month, from: first, to: last };
    }
    if (gran === "quarter") {
      const [first, exclusive] = quarterRange(year, quarter);
      const [y, m] = exclusive.split("-").map(Number) as [number, number];
      const last = new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10);
      return { kind: "quarter", label: `${year}-Q${quarter}`, from: first, to: last };
    }
    return { kind: "year", label: String(year), from: `${year}-01-01`, to: `${year}-12-31` };
  }

  async function doExport() {
    setBusy(true);
    setError(null);
    try {
      const range = resolveRange();
      const blob = await buildExport(range);
      downloadBlob(blob, `worklog-export-${range.label}.zip`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "导出失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl space-y-5">
      <h1 className="text-lg font-semibold">同步导出</h1>
      <p className="text-sm text-slate-500">
        导出 ZIP 数据包（snapshot/work-records/meetings/photos/README），可直接交给 Codex 生成周报、月度汇报或年度述职。
      </p>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm">
        <div className="flex gap-1">
          {([
            ["month", "按月"],
            ["quarter", "按季度"],
            ["year", "按年"],
          ] as const).map(([k, l]) => (
            <button
              key={k}
              onClick={() => setGran(k)}
              className={`rounded-lg border px-3 py-1.5 ${gran === k ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300"}`}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          onClick={doExport}
          disabled={busy}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          {busy ? "打包中…" : "导出 ZIP"}
        </button>
        <p className="text-xs text-slate-400">导出失败时可改为分月导出。</p>
      </div>
    </div>
  );
}

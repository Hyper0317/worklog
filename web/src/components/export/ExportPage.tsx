"use client";

import { useState } from "react";
import { monthRange, quarterRange } from "@/lib/domain/dates";
import { currentMonth } from "@/lib/domain/periods";
import { Select } from "@/components/Select";
import { SegmentedControl } from "@/components/SegmentedControl";
import { buildExport, downloadBlob, type ExportRange } from "@/lib/export/buildExport";

type Granularity = "month" | "quarter" | "year";
const GRANULARITY_OPTIONS = [
  { value: "month", label: "按月" },
  { value: "quarter", label: "按季度" },
  { value: "year", label: "按年" },
] as const;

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
      <h1 className="text-[22px] font-bold tracking-[-0.4px]">同步导出</h1>
      <p className="text-sm text-ink-secondary">
        导出 ZIP 数据包（snapshot/work-records/meetings/photos/README），可直接交给 Codex 生成周报、月度汇报或年度述职。
      </p>

      <div className="space-y-3 wl-card-panel p-5 text-sm">
        <SegmentedControl
          ariaLabel="导出周期"
          size="sm"
          value={gran}
          options={GRANULARITY_OPTIONS}
          onChange={setGran}
          className="w-[220px]"
        />
        <div className="flex flex-wrap items-center gap-2">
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
                onChange={(v) => setQuarter(Number(v) as 1|2|3|4)} />
            </div>
          )}
          {gran === "month" && (
            <input type="month" className="rounded-panel border border-line bg-white px-2.5 py-2 text-sm outline-none focus:border-brand" value={month} onChange={(e) => setMonth(e.target.value)} />
          )}
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <button
          onClick={doExport}
          disabled={busy}
          className="wl-btn-primary wl-btn-sm disabled:opacity-50"
        >
          {busy ? "打包中…" : "导出 ZIP"}
        </button>
        <p className="text-xs text-ink-light">导出失败时可改为分月导出。</p>
      </div>
    </div>
  );
}

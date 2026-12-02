"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { WorkRecordRow } from "@/lib/db/records";
import { useWorkstreams } from "@/lib/db/useWorkstreams";
import { useWorkDialog } from "@/components/work/WorkDialogProvider";
import PhotoSection from "@/components/photos/PhotoSection";
import { todayBeijing } from "@/lib/domain/dates";
import { isoWeekRange, currentMonth } from "@/lib/domain/periods";
import { DEPARTMENTS, STATUSES } from "@/lib/domain/enums";

const PAGE_SIZE = 30;

const RANGES = [
  ["today", "今天"],
  ["week", "本周"],
  ["month", "本月"],
  ["quarter", "本季度"],
  ["all", "全部"],
] as const;
type RangeKey = (typeof RANGES)[number][0];

function rangeBounds(key: RangeKey): [string | null, string | null] {
  const today = todayBeijing();
  if (key === "all") return [null, null];
  if (key === "today") return [today, today];
  if (key === "week") return isoWeekRange(today);
  if (key === "month") {
    const m = currentMonth();
    return [`${m}-01`, null];
  }
  const q = Math.floor(Number(today.slice(5, 7)) - 1) / 3 + 1;
  const firstMonth = (q - 1) * 3 + 1;
  return [`${today.slice(0, 4)}-${String(firstMonth).padStart(2, "0")}-01`, null];
}

type Cursor = { work_date: string; id: string } | null;

const selectCls =
  "rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm outline-none";

export default function RecordsView() {
  const supabase = createClient();
  const workstreams = useWorkstreams();
  const { openEdit } = useWorkDialog();
  const router = useRouter();
  const sp = useSearchParams();

  const [rows, setRows] = useState<WorkRecordRow[]>([]);
  const [cursor, setCursor] = useState<Cursor>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<WorkRecordRow | null>(null);
  const [undoId, setUndoId] = useState<string | null>(null);

  const q = sp.get("q") ?? "";
  const range = (sp.get("range") as RangeKey) ?? "month";
  const dept = sp.get("dept") ?? "";
  const code = sp.get("code") ?? "";
  const status = sp.get("status") ?? "";
  const level = sp.get("level") ?? "";

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(sp.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/records?${next.toString()}`);
  };

  const fetchPage = useCallback(
    async (reset: boolean) => {
      setLoading(true);
      const [from, to] = rangeBounds(range);
      let query = supabase
        .from("wl_work_records")
        .select("*, wl_workstreams!inner(code,name,department,id_code)")
        .is("archived_at", null)
        .order("work_date", { ascending: false })
        .order("id", { ascending: false })
        .limit(PAGE_SIZE + 1);

      if (from) query = query.gte("work_date", from);
      if (to) query = query.lte("work_date", to);
      if (status) query = query.eq("status", status);
      if (level === "core") query = query.eq("highlight_level", "核心成果");
      if (level === "key")
        query = query.in("highlight_level", ["重点", "核心成果"]);
      // 部门/编号筛选：本地映射为主线 id 集合（7 条固定主线，PostgREST 嵌入字段不支持直接 WHERE）
      const wsIds = workstreams
        .filter(
          (w) =>
            (!dept || w.department === dept) && (!code || w.code === code),
        )
        .map((w) => w.id);
      if (dept || code) {
        if (wsIds.length === 0) {
          setRows([]);
          setHasMore(false);
          setLoading(false);
          return;
        }
        query = query.in("workstream_id", wsIds);
      }
      if (q.trim()) {
        const pat = `%${q.trim()}%`;
        query = query.or(
          `project_name.ilike.${pat},action_text.ilike.${pat},result_text.ilike.${pat},impact_text.ilike.${pat}`,
        );
      }
      if (!reset && cursor) {
        query = query.or(
          `work_date.lt.${cursor.work_date},and(work_date.eq.${cursor.work_date},id.lt.${cursor.id})`,
        );
      }

      const { data, error } = await query;
      setLoading(false);
      if (error) {
        console.error(error);
        return;
      }
      const page = (data ?? []) as unknown as WorkRecordRow[];
      const nextHasMore = page.length > PAGE_SIZE;
      const visible = page.slice(0, PAGE_SIZE);
      setRows((prev) => (reset ? visible : [...prev, ...visible]));
      const last = visible[visible.length - 1];
      setCursor(last ? { work_date: last.work_date, id: last.id } : null);
      setHasMore(nextHasMore);
    },
    [supabase, range, status, level, dept, code, q, cursor, workstreams],
  );

  useEffect(() => {
    void fetchPage(true);
    const onChange = () => void fetchPage(true);
    window.addEventListener("wl:data-changed", onChange);
    return () => window.removeEventListener("wl:data-changed", onChange);
  }, [fetchPage]);

  const groups = useMemo(() => {
    const map = new Map<string, WorkRecordRow[]>();
    for (const r of rows) {
      const arr = map.get(r.work_date) ?? [];
      arr.push(r);
      map.set(r.work_date, arr);
    }
    return [...map.entries()];
  }, [rows]);

  async function archive(row: WorkRecordRow) {
    const { error } = await supabase.rpc("fn_wl_archive_work_record", {
      p_id: row.id,
    });
    if (!error) {
      setSelected(null);
      setUndoId(row.id);
      window.dispatchEvent(new Event("wl:data-changed"));
      setTimeout(() => setUndoId(null), 8000);
    }
  }

  async function undoArchive() {
    if (!undoId) return;
    await supabase
      .from("wl_work_records")
      .update({ archived_at: null })
      .eq("id", undoId);
    setUndoId(null);
    window.dispatchEvent(new Event("wl:data-changed"));
  }

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">工作记录</h1>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-lg border border-slate-300">
          {RANGES.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setParam("range", key === "month" ? "" : key)}
              className={`px-3 py-1.5 text-sm ${
                range === key ? "bg-slate-900 text-white" : "bg-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <select
          aria-label="部门筛选"
          className={selectCls}
          value={dept}
          onChange={(e) => setParam("dept", e.target.value)}
        >
          <option value="">全部部门</option>
          {DEPARTMENTS.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <select
          className={selectCls}
          value={code}
          onChange={(e) => setParam("code", e.target.value)}
        >
          <option value="">全部固定编号</option>
          {workstreams.map((w) => (
            <option key={w.id} value={w.code}>
              {w.code} · {w.name}
            </option>
          ))}
        </select>
        <select
          className={selectCls}
          value={status}
          onChange={(e) => setParam("status", e.target.value)}
        >
          <option value="">全部状态</option>
          {STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          className={selectCls}
          value={level}
          onChange={(e) => setParam("level", e.target.value)}
        >
          <option value="">全部亮点</option>
          <option value="key">重点（含核心）</option>
          <option value="core">仅核心成果</option>
        </select>
        <input
          defaultValue={q}
          placeholder="搜索项目/内容/结果/影响"
          className="min-w-56 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none"
          onKeyDown={(e) => {
            if (e.key === "Enter") setParam("q", (e.target as HTMLInputElement).value);
          }}
        />
      </div>

      <div className="space-y-5">
        {groups.length === 0 && !loading && (
          <p className="text-sm text-slate-400">没有符合条件的记录，按 N 新建。</p>
        )}
        {groups.map(([date, items]) => (
          <section key={date}>
            <h2 className="mb-2 text-xs font-medium text-slate-400">{date}</h2>
            <div className="space-y-2">
              {items.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setSelected(r)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-left text-sm hover:border-slate-400"
                >
                  <div className="min-w-0">
                    <span className="mr-2 font-mono text-xs text-slate-400">
                      {r.display_id}
                    </span>
                    <span className="truncate">{r.project_name}</span>
                    <span className="ml-2 text-xs text-slate-400">
                      {r.wl_workstreams?.department}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {r.highlight_level !== "一般" && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-xs ${
                          r.highlight_level === "核心成果"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {r.highlight_level}
                      </span>
                    )}
                    <span className="text-xs text-slate-500">{r.status}</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>

      {hasMore && (
        <button
          onClick={() => void fetchPage(false)}
          disabled={loading}
          className="w-full rounded-lg border border-slate-300 bg-white py-2 text-sm disabled:opacity-50"
        >
          {loading ? "加载中…" : "加载更多"}
        </button>
      )}

      {undoId && (
        <div className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white">
          记录已删除
          <button className="underline" onClick={undoArchive}>
            撤销
          </button>
        </div>
      )}

      {selected && (
        <DetailSidebar
          row={selected}
          onClose={() => setSelected(null)}
          onEdit={() => openEdit(selected.id)}
          onDelete={() => archive(selected)}
        />
      )}
    </div>
  );
}

function DetailSidebar({
  row,
  onClose,
  onEdit,
  onDelete,
}: {
  row: WorkRecordRow;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const fields: [string, string | null | undefined][] = [
    ["主线", row.wl_workstreams ? `${row.wl_workstreams.code} · ${row.wl_workstreams.name}` : ""],
    ["类型", row.work_type],
    ["角色", row.my_role],
    ["日期", row.work_date],
    ["做了什么", row.action_text],
    ["当前结果", row.result_text],
    ["下一步", row.next_step],
    ["业务影响", row.impact_text],
    ["证据链接", row.evidence_url],
  ];

  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-black/20" onMouseDown={onClose}>
      <aside
        className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-white p-6 shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <div className="font-mono text-xs text-slate-400">{row.display_id}</div>
            <h3 className="mt-1 text-base font-semibold">{row.project_name}</h3>
          </div>
          <button onClick={onClose} className="text-slate-400">
            ✕
          </button>
        </div>
        <div className="mt-3 flex gap-2 text-xs">
          <span className="rounded bg-slate-100 px-2 py-1">{row.status}</span>
          {row.highlight_level !== "一般" && (
            <span className="rounded bg-amber-100 px-2 py-1 text-amber-800">
              {row.highlight_level}
            </span>
          )}
        </div>
        <dl className="mt-5 space-y-3 text-sm">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-slate-400">{label}</dt>
              <dd className="mt-0.5 whitespace-pre-wrap break-all text-slate-800">
                {value || "—"}
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-5">
          <PhotoSection recordId={row.id} />
        </div>
        <div className="mt-auto flex gap-2 pt-8">
          <button
            onClick={onEdit}
            className="flex-1 rounded-lg bg-slate-900 py-2 text-sm text-white"
          >
            编辑
          </button>
          {confirming ? (
            <button
              onClick={onDelete}
              className="flex-1 rounded-lg bg-red-600 py-2 text-sm text-white"
            >
              确认删除
            </button>
          ) : (
            <button
              onClick={() => setConfirming(true)}
              className="flex-1 rounded-lg border border-slate-300 py-2 text-sm"
            >
              删除
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}

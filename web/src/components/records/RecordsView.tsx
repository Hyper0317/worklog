"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, type ReadonlyURLSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { compareWorkRecordsNewestFirst, type WorkRecordRow } from "@/lib/db/records";
import { categoryPath, useCategories } from "@/lib/db/useCategories";
import { useWorkDialog } from "@/components/work/WorkDialogProvider";
import { todayBeijing } from "@/lib/domain/dates";
import { isoWeekRange, currentMonth } from "@/lib/domain/periods";
import { HIGHLIGHTS, STATUSES } from "@/lib/domain/enums";
import PhotoSection from "@/components/photos/PhotoSection";
import { Icon } from "@/components/Icon";
import { Select } from "@/components/Select";
import { SegmentedControl } from "@/components/SegmentedControl";

const PAGE_SIZE = 30;
const RANGES = [
  ["today", "今天"], ["week", "本周"], ["month", "本月"],
  ["quarter", "本季度"], ["all", "全部"],
] as const;
type RangeKey = (typeof RANGES)[number][0];

function rangeBounds(key: RangeKey): [string | null, string | null] {
  const today = todayBeijing();
  if (key === "all") return [null, null];
  if (key === "today") return [today, today];
  if (key === "week") return isoWeekRange(today);
  if (key === "month") return [`${currentMonth()}-01`, null];
  const q = Math.floor((Number(today.slice(5, 7)) - 1) / 3) + 1;
  return [`${today.slice(0, 4)}-${String((q - 1) * 3 + 1).padStart(2, "0")}-01`, null];
}

type Cursor = { work_date: string; created_at: string } | null;
type RecordFilters = {
  q: string;
  range: RangeKey;
  l1: string;
  l2: string;
  status: string;
  level: string;
};

function readFilters(search: URLSearchParams | ReadonlyURLSearchParams): RecordFilters {
  const rawRange = search.get("range");
  const range = RANGES.some(([key]) => key === rawRange) ? rawRange as RangeKey : "month";
  return {
    q: search.get("q") ?? "",
    range,
    l1: search.get("l1") ?? "",
    l2: search.get("l2") ?? "",
    status: search.get("status") ?? "",
    level: search.get("level") ?? "",
  };
}

export default function RecordsView() {
  const supabase = createClient();
  const { tree, byId, ready } = useCategories();
  const { openEdit } = useWorkDialog();
  const sp = useSearchParams();
  const [filters, setFilters] = useState<RecordFilters>(() => readFilters(sp));
  const filtersRef = useRef(filters);

  const [rows, setRows] = useState<WorkRecordRow[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<WorkRecordRow | null>(null);
  const [undoId, setUndoId] = useState<string | null>(null);
  const cursorRef = useRef<Cursor>(null);
  const requestIdRef = useRef(0);

  const { q, range, l1, l2, status, level } = filters;

  const setParams = (patch: Partial<RecordFilters>) => {
    const next = { ...filtersRef.current, ...patch };
    filtersRef.current = next;
    setSelected(null);
    setFilters(next);

    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(next)) {
      if (value && !(key === "range" && value === "month")) {
        params.set(key, value);
      }
    }
    const query = params.toString();
    window.history.replaceState(null, "", `/records${query ? `?${query}` : ""}`);
  };

  useEffect(() => {
    const onPopState = () => {
      const next = readFilters(new URLSearchParams(window.location.search));
      filtersRef.current = next;
      setFilters(next);
      setSelected(null);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const l1Node = tree.find((t) => t.l1.id === l1);

  const fetchPage = useCallback(async (reset: boolean) => {
    if (!ready) return;
    const requestId = ++requestIdRef.current;
    if (reset) {
      cursorRef.current = null;
      setRows([]);
      setHasMore(false);
    }
    setLoading(true);
    const [from, to] = rangeBounds(range);
    let query = supabase
      .from("wl_work_records")
      .select("*")
      .is("archived_at", null)
      .order("work_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("display_id", { ascending: false })
      .limit(PAGE_SIZE + 1);

    if (from) query = query.gte("work_date", from);
    if (to) query = query.lte("work_date", to);
    if (status) query = query.eq("status", status);
    if (level === "core") query = query.eq("highlight_level", "核心成果");
    if (level === "key") query = query.in("highlight_level", ["重点", "核心成果"]);
    if (l2) query = query.eq("category_id", l2);
    else if (l1) {
      const ids = (l1Node?.children ?? []).map((c) => c.id);
      if (ids.length === 0) { setRows([]); setHasMore(false); setLoading(false); return; }
      query = query.in("category_id", ids);
    }
    if (q.trim()) {
      const pat = `%${q.trim()}%`;
      query = query.or(
        `project_name.ilike.${pat},action_text.ilike.${pat},result_text.ilike.${pat},impact_text.ilike.${pat}`,
      );
    }
    const cursor = cursorRef.current;
    if (!reset && cursor) {
      query = query.or(
        `work_date.lt.${cursor.work_date},and(work_date.eq.${cursor.work_date},created_at.lt.${cursor.created_at})`,
      );
    }

    const { data, error } = await query;
    if (requestId !== requestIdRef.current) return;
    setLoading(false);
    if (error) { console.error(error); return; }
    const page = (data ?? []) as WorkRecordRow[];
    const visible = page.slice(0, PAGE_SIZE);
    setRows((prev) => (reset ? visible : [...prev, ...visible]));
    const last = visible[visible.length - 1];
    cursorRef.current = last
      ? { work_date: last.work_date, created_at: last.created_at }
      : null;
    setHasMore(page.length > PAGE_SIZE);
  }, [supabase, ready, range, status, level, l1, l2, l1Node, q]);

  useEffect(() => {
    void fetchPage(true);
    const onChange = () => void fetchPage(true);
    window.addEventListener("wl:data-changed", onChange);
    return () => window.removeEventListener("wl:data-changed", onChange);
  }, [fetchPage]);

  const sortedRows = useMemo(
    () => [...rows].sort(compareWorkRecordsNewestFirst),
    [rows],
  );

  const groups = useMemo(() => {
    const map = new Map<string, WorkRecordRow[]>();
    for (const r of sortedRows) {
      (map.get(r.work_date) ?? map.set(r.work_date, []).get(r.work_date)!).push(r);
    }
    return [...map.entries()];
  }, [sortedRows]);

  async function archive(row: WorkRecordRow) {
    const { error } = await supabase.rpc("fn_wl_archive_work_record", { p_id: row.id });
    if (!error) {
      setSelected(null);
      setUndoId(row.id);
      window.dispatchEvent(new Event("wl:data-changed"));
      setTimeout(() => setUndoId(null), 8000);
    }
  }
  async function undoArchive() {
    if (!undoId) return;
    await supabase.from("wl_work_records").update({ archived_at: null }).eq("id", undoId);
    setUndoId(null);
    window.dispatchEvent(new Event("wl:data-changed"));
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-bold tracking-[-0.4px]">工作记录</h1>
        <button
          onClick={() => window.dispatchEvent(new CustomEvent("wl:new-work"))}
          className="wl-btn-primary wl-btn-sm"
        >
          <Icon name="plus" size={15} /> 新建工作
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl
          ariaLabel="工作记录时间范围"
          value={range}
          options={RANGES.map(([value, label]) => ({ value, label }))}
          onChange={(value) => setParams({ range: value })}
          className="w-[340px] max-w-full shrink-0"
        />
        <div className="w-[130px]">
          <Select ariaLabel="一级分类筛选" pill value={l1}
            placeholder="全部一级"
            options={[{ value: "", label: "全部一级" }, ...tree.map(({ l1: n }) => ({ value: n.id, label: n.name }))]}
            onChange={(v) => setParams({ l1: v, l2: "" })} />
        </div>
        <div className="w-[130px]">
          <Select ariaLabel="二级分类筛选" pill value={l2}
            placeholder="全部二级"
            disabled={!l1Node}
            options={[{ value: "", label: "全部二级" }, ...(l1Node?.children ?? []).map((c) => ({ value: c.id, label: c.name }))]}
            onChange={(v) => setParams({ l2: v })} />
        </div>
        <div className="w-[120px]">
          <Select pill value={status}
            placeholder="全部状态"
            options={[{ value: "", label: "全部状态" }, ...STATUSES.map((s) => ({ value: s, label: s }))]}
            onChange={(v) => setParams({ status: v })} />
        </div>
        <div className="w-[140px]">
          <Select pill value={level}
            placeholder="全部亮点"
            options={[
              { value: "", label: "全部亮点" },
              { value: "key", label: "重点（含核心）" },
              { value: "core", label: "仅核心成果" },
            ]}
            onChange={(v) => setParams({ level: v })} />
        </div>
        <div className="relative min-w-56 flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-light">
            <Icon name="search" size={15} />
          </span>
          <input key={q} defaultValue={q} placeholder="搜索项目/内容/结果/影响"
            className="w-full rounded-panel border border-line py-2 pl-9 pr-3 text-sm outline-none focus:border-brand"
            onKeyDown={(e) => { if (e.key === "Enter") setParams({ q: (e.target as HTMLInputElement).value }); }} />
        </div>
      </div>

      <div className="min-h-[240px] space-y-5 [overflow-anchor:none]">
        {loading && rows.length === 0 && (
          <p className="py-3 text-sm text-ink-light" role="status">正在加载工作记录…</p>
        )}
        {ready && groups.length === 0 && !loading && (
          <p className="text-sm text-ink-light">没有符合条件的记录，按 N 新建。</p>
        )}
        {groups.map(([date, items]) => (
          <section key={date}>
            <h2 className="mb-2 text-xs font-medium text-ink-light">{date}</h2>
            <div className="space-y-2">
              {items.map((r) => {
                const path = categoryPath(byId, r.category_id);
                return (
                  <button key={r.id} onClick={() => setSelected(r)}
                    className="flex w-full items-center justify-between rounded-panel border border-line bg-card px-4 py-3 text-left text-sm shadow-soft transition-all hover:shadow-panel">
                    <div className="min-w-0">
                      <span className="mr-2 font-mono text-xs text-ink-light">{r.display_id}</span>
                      <span className="truncate">{r.project_name}</span>
                      <span className="ml-2 text-xs text-ink-light">{path ? `${path.l1} / ${path.l2}` : ""}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {r.highlight_level !== "一般" && (
                        <span className={r.highlight_level === "核心成果" ? "wl-badge-rose" : "wl-badge-amber"}>
                          {r.highlight_level}
                        </span>
                      )}
                      <span className={listStatusBadge(r.status)}>{r.status}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {hasMore && (
        <button onClick={() => void fetchPage(false)} disabled={loading}
          className="wl-btn-outline w-full">
          {loading ? "加载中…" : "加载更多"}
        </button>
      )}

      {undoId && (
        <div className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-panel bg-brand px-4 py-2 text-sm text-white">
          记录已删除
          <button className="underline" onClick={undoArchive}>撤销</button>
        </div>
      )}

      {selected && (
        <DetailSidebar row={selected} onClose={() => setSelected(null)}
          onEdit={() => openEdit(selected.id)} onDelete={() => archive(selected)} />
      )}
    </div>
  );
}

function DetailSidebar({ row, onClose, onEdit, onDelete }: {
  row: WorkRecordRow; onClose: () => void; onEdit: () => void; onDelete: () => void;
}) {
  const { byId } = useCategories();
  const [confirming, setConfirming] = useState(false);
  const path = categoryPath(byId, row.category_id);
  const fields: [string, string | null | undefined][] = [
    ["分类", path ? `${path.l1} / ${path.l2Code ? path.l2Code + " · " : ""}${path.l2}` : ""],
    ["角色", row.my_role], ["日期", row.work_date],
    ["做了什么", row.action_text], ["当前结果", row.result_text],
    ["下一步", row.next_step], ["业务影响", row.impact_text], ["证据链接", row.evidence_url],
  ];
  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-black/45 animate-fade-in" onMouseDown={onClose}>
      <aside data-record-drawer="true" className="flex h-full w-full max-w-md flex-col bg-card shadow-float motion-safe:animate-drawer-in will-change-transform"
        onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between border-b border-line px-6 pb-4 pt-5">
          <div>
            <div className="font-mono text-xs text-ink-light">{row.display_id}</div>
            <h3 className="mt-1 text-[17px] font-bold tracking-[-0.3px]">{row.project_name}</h3>
          </div>
          <button onClick={onClose} aria-label="关闭"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-black/5 text-ink-secondary transition-colors hover:bg-black/10">
            <Icon name="close" size={16} />
          </button>
        </div>

        <div className="wl-scroll flex-1 overflow-y-auto px-6 py-5">
        <div className="flex gap-2 text-xs">
          <span className={listStatusBadge(row.status)}>{row.status}</span>
          {row.highlight_level === "核心成果" && <span className="wl-badge-rose">核心成果</span>}
          {row.highlight_level === "重点" && <span className="wl-badge-amber">重点</span>}
        </div>
        <dl className="mt-5 space-y-4 text-sm">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-semibold text-ink-secondary">{label}</dt>
              <dd className="mt-0.5 whitespace-pre-wrap break-all text-ink">{value || "—"}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5"><PhotoSection recordId={row.id} /></div>
        </div>

        <div className="flex gap-2.5 border-t border-line px-6 py-4">
          <button onClick={onEdit} className="wl-btn-primary flex-1">编辑</button>
          {confirming ? (
            <button onClick={onDelete} className="wl-btn-danger flex-1">确认删除</button>
          ) : (
            <button onClick={() => setConfirming(true)} className="wl-btn-outline flex-1">删除</button>
          )}
        </div>
      </aside>
    </div>
  );
}

function listStatusBadge(status: string) {
  const map: Record<string, string> = {
    已完成: "wl-badge-success",
    推进中: "wl-badge-brand",
    待审核: "wl-badge-warning",
    暂停: "wl-badge-neutral",
    取消: "wl-badge-danger",
    未开始: "wl-badge-neutral",
  };
  return map[status] ?? "wl-badge-neutral";
}

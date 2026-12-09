"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { currentMonth } from "@/lib/domain/periods";
import { monthRange } from "@/lib/domain/dates";
import {
  fileToMatrix,
  parseMatrix,
  summarize,
  textToMatrix,
  type L2Category,
  type ParseResult,
} from "@/lib/import/parseMeetings";
import { useCategories } from "@/lib/db/useCategories";
import { Select } from "@/components/Select";
import { SegmentedControl } from "@/components/SegmentedControl";

type Meeting = {
  id: string;
  meeting_date: string;
  meeting_name: string;
  category_id: string;
  duration_minutes: number;
  import_batch_id: string;
};

type Batch = {
  id: string;
  target_month: string;
  mode: string;
  source_name: string;
  inserted_rows: number;
  skipped_duplicates: number;
  status: string;
  created_at: string;
};

const inputCls =
  "rounded-panel border border-line bg-white px-2 py-1.5 text-sm outline-none focus:border-brand";

export default function MeetingsPage() {
  const supabase = createClient();
  const { tree, l2, byId, ready: catReady } = useCategories();
  const l2ForParse: L2Category[] = l2.map((c) => {
    const parent = c.parent_id ? tree.find((t) => t.l1.id === c.parent_id) : undefined;
    return { id: c.id, name: c.name, code: c.code, l1Name: parent?.l1.name ?? "" };
  });
  const [month, setMonth] = useState(currentMonth());
  const [paste, setPaste] = useState("");
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [mode, setMode] = useState<"replace" | "append">("replace");
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [aliveCount, setAliveCount] = useState(0);
  const [tab, setTab] = useState<"import" | "list">("import");
  const [sourceType, setSourceType] = useState<"paste" | "xlsx" | "csv">("paste");
  const [sourceName, setSourceName] = useState("粘贴导入");

  const loadMonth = useCallback(async () => {
    const [first, afterLast] = monthRange(month);
    const [mRes, bRes] = await Promise.all([
      supabase
        .from("wl_meetings")
        .select(
          "id,meeting_date,meeting_name,category_id,duration_minutes,import_batch_id",
        )
        .gte("meeting_date", first)
        .lt("meeting_date", afterLast)
        .is("archived_at", null)
        .order("meeting_date"),
      supabase
        .from("wl_meeting_imports")
        .select(
          "id,target_month,mode,source_name,inserted_rows,skipped_duplicates,status,created_at",
        )
        .eq("target_month", first)
        .order("created_at", { ascending: false }),
    ]);
    setMeetings((mRes.data ?? []) as Meeting[]);
    setBatches((bRes.data ?? []) as Batch[]);
    setAliveCount(mRes.data?.length ?? 0);
  }, [supabase, month]);

  useEffect(() => {
    void loadMonth();
    setParsed(null);
    setResultMsg(null);
  }, [loadMonth]);

  function doParse(matrix: string[][]) {
    if (!catReady) { setError("分类尚未加载完成，请稍后再试"); return; }
    setResultMsg(null);
    setError(null);
    setParsed(parseMatrix(matrix, month, l2ForParse));
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const lower = f.name.toLowerCase();
    setSourceType(lower.endsWith(".csv") || lower.endsWith(".txt") ? "csv" : "xlsx");
    setSourceName(f.name);
    const matrix = await fileToMatrix(f);
    doParse(matrix);
  }

  const summary = parsed ? summarize(parsed) : null;

  async function submit() {
    if (!parsed || parsed.valid.length === 0) return;
    setSubmitting(true);
    setError(null);
    const rows = parsed.valid.map((v) => ({
      meeting_date: v.meeting_date,
      meeting_name: v.meeting_name,
      category: v.category,
      duration_minutes: v.duration_minutes,
    }));
    const { data, error } = await supabase.rpc("fn_wl_import_meetings", {
      p_target_month: `${month}-01`,
      p_mode: mode,
      p_source_type: sourceType,
      p_source_name: sourceName,
      p_rows: rows,
    });
    setSubmitting(false);
    if (error) {
      setError(error.message);
      return;
    }
    const r = data as {
      deleted_rows: number;
      inserted_rows: number;
      skipped_duplicates: number;
    };
    setResultMsg(
      `完成：删除 ${r.deleted_rows} 行，新增 ${r.inserted_rows} 行，重复跳过 ${r.skipped_duplicates} 行`,
    );
    setParsed(null);
    setPaste("");
    setConfirm(false);
    await loadMonth();
  }

  async function revoke(b: Batch) {
    if (!confirmText(`撤销批次 ${b.source_name}？该批次存活会议将被删除。`)) return;
    const { error } = await supabase.rpc("fn_wl_revoke_meeting_import", {
      p_batch_id: b.id,
    });
    if (error) setError(error.message);
    await loadMonth();
  }

  const viewOptions: ReadonlyArray<{
    value: "import" | "list";
    label: string;
  }> = [
    { value: "import", label: "导入数据" },
    { value: "list", label: `当月会议（${aliveCount}）` },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.4px]">会议记录</h1>
          <p className="mt-0.5 text-[13px] text-ink-secondary">整月批量导入 · 单条可在当月表编辑</p>
        </div>
        <input
          type="month"
          className="rounded-panel border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        />
      </div>

      <SegmentedControl
        ariaLabel="会议视图"
        value={tab}
        options={viewOptions}
        onChange={setTab}
        className="w-full max-w-[340px]"
      />

      {error && <p className="rounded-panel bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      {resultMsg && <p className="rounded-panel bg-success-soft p-3 text-sm text-success">{resultMsg}</p>}

      {tab === "import" && (
        <div className="space-y-4">
          <div className="wl-card-panel p-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-medium">1. 粘贴或上传（四列：日期/名称/二级分类/时长）</h2>
              <label className="wl-btn-outline wl-btn-sm cursor-pointer">
                选择文件
                <input type="file" accept=".csv,.xlsx,.xls,.txt" onChange={onFile} className="hidden" />
              </label>
            </div>
            <textarea
              rows={6}
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder={"2026-11-03\t体系月度例会\t1.1\t90分钟\n11月5日\tPOP评审\tPOP\t1:30"}
              className="wl-input py-2.5 font-mono text-xs leading-relaxed"
            />
            <button
              onClick={() => {
                setSourceType("paste");
                setSourceName("粘贴导入");
                doParse(textToMatrix(paste));
              }}
              disabled={!paste.trim() || !catReady}
              className="mt-2 wl-btn-primary wl-btn-sm disabled:opacity-40"
            >
              解析预览
            </button>
          </div>

          {parsed && summary && (
            <div className="wl-card-panel p-4">
              <h2 className="text-sm font-medium">2. 预览</h2>
              <div className="mt-2 grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
                <Stat label="有效行" value={summary.totalRows} />
                <Stat label="总时长（小时）" value={(summary.totalMinutes / 60).toFixed(1)} />
                <Stat label="错误行" value={summary.errorRows} danger={summary.errorRows > 0} />
                <Stat label="跳过表头/合计" value={summary.skipped} />
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-secondary">
                {summary.byL1.map((d) => (
                  <span key={d.name}>
                    {d.name}：{d.count} 场 / {d.minutes} 分钟
                  </span>
                ))}
              </div>

              {parsed.errors.length > 0 && (
                <div className="mt-3 rounded-panel bg-danger-soft p-3">
                  <div className="text-sm font-semibold text-danger">错误行（不会写入，请改源数据后重新解析）</div>
                  <ul className="mt-1 space-y-0.5 text-xs text-danger">
                    {parsed.errors.map((e) => (
                      <li key={e.rowNo}>
                        第 {e.rowNo} 行：{e.reason}（原值：{e.raw.join(" | ")}）
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-4 max-h-64 overflow-auto rounded-panel border border-line">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-canvas text-left">
                    <tr>
                      <th className="p-2">日期</th><th className="p-2">名称</th>
                      <th className="p-2">分类</th><th className="p-2">分钟</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsed.valid.map((v, i) => (
                      <tr key={i} className="border-t border-line">
                        <td className="p-2">{v.meeting_date}</td>
                        <td className="p-2">{v.meeting_name}</td>
                        <td className="p-2">{v.l1Name} / {v.categoryName}</td>
                        <td className="p-2">{v.duration_minutes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex items-center gap-4 text-sm">
                <label className="flex items-center gap-1">
                  <input
                    type="radio"
                    checked={mode === "replace"}
                    onChange={() => setMode("replace")}
                  />
                  替换本月（默认）
                </label>
                <label className="flex items-center gap-1">
                  <input
                    type="radio"
                    checked={mode === "append"}
                    onChange={() => setMode("append")}
                  />
                  追加（重复自动跳过）
                </label>
              </div>

              {!confirm ? (
                <button
                  onClick={() => setConfirm(true)}
                  disabled={parsed.valid.length === 0 || parsed.errors.length > 0}
                  className="mt-3 wl-btn-primary wl-btn-sm disabled:opacity-40"
                >
                  确认导入
                </button>
              ) : (
                <div className="mt-3 rounded-panel border border-warning/40 bg-warning-soft p-3 text-sm">
                  {mode === "replace"
                    ? `替换将先软删除当月现有 ${aliveCount} 行，再写入 ${parsed.valid.length} 行，此操作可通过撤销批次恢复。`
                    : `将追加 ${parsed.valid.length} 行，与当月存活记录完全重复的行会被跳过。`}
                  <div className="mt-2 flex gap-2">
                    <button
                      onClick={submit}
                      disabled={submitting}
                      className="wl-btn-danger wl-btn-sm disabled:opacity-50"
                    >
                      {submitting ? "写入中…" : "我已确认，执行"}
                    </button>
                    <button onClick={() => setConfirm(false)} className="wl-btn-outline wl-btn-sm">
                      取消
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <BatchHistory batches={batches} onRevoke={revoke} />
        </div>
      )}

      {tab === "list" && (
        <MeetingTable meetings={meetings} onChanged={loadMonth} />
      )}
    </div>
  );
}

function Stat({ label, value, danger }: { label: string; value: React.ReactNode; danger?: boolean }) {
  return (
    <div className="rounded-panel bg-canvas p-2">
      <div className="text-xs text-ink-secondary">{label}</div>
      <div className={`text-lg font-semibold ${danger ? "text-danger" : ""}`}>{value}</div>
    </div>
  );
}

function BatchHistory({
  batches,
  onRevoke,
}: {
  batches: Batch[];
  onRevoke: (b: Batch) => void;
}) {
  return (
    <div className="wl-card-panel p-4">
      <h2 className="text-sm font-medium">导入批次</h2>
      {batches.length === 0 && <p className="mt-2 text-sm text-ink-light">本月尚无导入</p>}
      <ul className="mt-2 space-y-1 text-sm">
        {batches.map((b) => (
          <li key={b.id} className="flex items-center justify-between rounded-panel bg-canvas px-3 py-2">
            <div>
              <span className="font-medium">{b.mode === "replace" ? "替换" : "追加"}</span>
              <span className="ml-2 text-xs text-ink-secondary">
                {new Date(b.created_at).toLocaleString("zh-CN")} · 新增 {b.inserted_rows}
                {b.skipped_duplicates > 0 && ` · 跳过 ${b.skipped_duplicates}`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={
                  b.status === "active"
                    ? "wl-badge-success"
                    : "wl-badge-neutral"
                }
              >
                {b.status === "active" ? "存活" : b.status === "revoked" ? "已撤销" : "已被替换覆盖"}
              </span>
              {b.status === "active" && (
                <button onClick={() => onRevoke(b)} className="text-xs text-danger hover:underline">
                  撤销本批
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MeetingTable({
  meetings,
  onChanged,
}: {
  meetings: Meeting[];
  onChanged: () => Promise<void> | void;
}) {
  const supabase = createClient();
  const { tree, byId } = useCategories();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Meeting | null>(null);
  const [draftL1, setDraftL1] = useState("");
  const [rowError, setRowError] = useState<string | null>(null);

  function startEdit(m: Meeting) {
    setEditing(m.id);
    setDraft({ ...m });
    const node = byId.get(m.category_id);
    setDraftL1(node?.parent_id ?? "");
    setRowError(null);
  }

  async function saveEdit() {
    if (!draft) return;
    const { error } = await supabase
      .from("wl_meetings")
      .update({
        meeting_date: draft.meeting_date,
        meeting_name: draft.meeting_name,
        category_id: draft.category_id,
        duration_minutes: draft.duration_minutes,
      })
      .eq("id", draft.id);
    if (error) {
      setRowError(error.message);
      return;
    }
    setEditing(null);
    await onChanged();
  }

  async function remove(m: Meeting) {
    if (!confirmText(`删除会议「${m.meeting_name}」？`)) return;
    await supabase.from("wl_meetings").update({ archived_at: new Date().toISOString() }).eq("id", m.id);
    await onChanged();
  }

  if (meetings.length === 0)
    return <p className="text-sm text-ink-light">当月没有会议数据。</p>;

  return (
    <div className="wl-card-panel">
      {rowError && <p className="p-2 text-xs text-danger">{rowError}</p>}
      <table className="w-full text-sm">
        <thead className="bg-canvas text-left text-xs text-ink-secondary">
          <tr>
            <th className="p-2">日期</th><th className="p-2">名称</th>
            <th className="p-2">分类</th><th className="p-2">分钟</th><th className="p-2"></th>
          </tr>
        </thead>
        <tbody>
          {meetings.map((m) => (
            <tr key={m.id} className="border-t border-line">
              {editing === m.id && draft ? (
                <>
                  <td className="p-1">
                    <input
                      type="date"
                      className="w-36 rounded-control border border-line px-1.5 py-1 text-xs focus:border-brand"
                      value={draft.meeting_date}
                      onChange={(e) => setDraft({ ...draft, meeting_date: e.target.value })}
                    />
                  </td>
                  <td className="p-1">
                    <input
                      className="w-full rounded-control border border-line px-1.5 py-1 text-xs focus:border-brand"
                      value={draft.meeting_name}
                      onChange={(e) => setDraft({ ...draft, meeting_name: e.target.value })}
                    />
                  </td>
                  <td className="p-1">
                    <div className="flex gap-1">
                      <div className="min-w-[88px] flex-1">
                        <Select size="sm" value={draftL1} placeholder="一级"
                          options={[{ value: "", label: "一级" }, ...tree.map(({ l1: n }) => ({ value: n.id, label: n.name }))]}
                          onChange={(v) => { setDraftL1(v); setDraft({ ...draft, category_id: "" }); }} />
                      </div>
                      <div className="min-w-[100px] flex-1">
                        <Select size="sm" value={draft.category_id} placeholder="二级"
                          disabled={!draftL1}
                          options={[{ value: "", label: "二级" }, ...(tree.find((t) => t.l1.id === draftL1)?.children ?? []).map((c) => ({ value: c.id, label: c.name }))]}
                          onChange={(v) => setDraft({ ...draft, category_id: v })} />
                      </div>
                    </div>
                  </td>
                  <td className="p-1">
                    <input
                      type="number"
                      min={1}
                      className="w-20 rounded-control border border-line px-1.5 py-1 text-xs focus:border-brand"
                      value={draft.duration_minutes}
                      onChange={(e) =>
                        setDraft({ ...draft, duration_minutes: Number(e.target.value) })
                      }
                    />
                  </td>
                  <td className="whitespace-nowrap p-1 text-xs">
                    <button onClick={saveEdit} className="text-success font-medium hover:underline">保存</button>
                    <button onClick={() => setEditing(null)} className="ml-2 text-ink-secondary underline">
                      取消
                    </button>
                  </td>
                </>
              ) : (
                <>
                  <td className="p-2">{m.meeting_date}</td>
                  <td className="p-2">{m.meeting_name}</td>
                  <td className="p-2 text-xs text-ink-secondary">
                    {(() => {
                      const c = byId.get(m.category_id);
                      const p = c?.parent_id ? byId.get(c.parent_id) : null;
                      return p ? `${p.name} / ${c?.name}` : c?.name ?? "—";
                    })()}
                  </td>
                  <td className="p-2">{m.duration_minutes}</td>
                  <td className="whitespace-nowrap p-2 text-xs">
                    <button onClick={() => startEdit(m)} className="text-ink-secondary underline">编辑</button>
                    <button onClick={() => remove(m)} className="ml-2 text-danger hover:underline">
                      删除
                    </button>
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// 浏览器 confirm 包装（便于以后替换为自定义弹窗）
function confirmText(msg: string): boolean {
  return window.confirm(msg);
}

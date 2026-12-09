"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { invalidateCategories, loadCategories, useCategories, type Category } from "@/lib/db/useCategories";

type Usage = Record<string, { work: number; meeting: number }>;

export default function CategoryManager() {
  const supabase = createClient();
  const { tree, ready } = useCategories();
  const [usage, setUsage] = useState<Usage>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [newL1, setNewL1] = useState("");
  const [addingL2, setAddingL2] = useState<string | null>(null);
  const [newL2, setNewL2] = useState("");
  const [newL2Code, setNewL2Code] = useState("");

  async function refreshUsage() {
    const [{ data: w }, { data: m }] = await Promise.all([
      supabase.from("wl_work_records").select("category_id"),
      supabase.from("wl_meetings").select("category_id").is("archived_at", null),
    ]);
    const u: Usage = {};
    for (const r of w ?? []) u[r.category_id] = { work: (u[r.category_id]?.work ?? 0) + 1, meeting: u[r.category_id]?.meeting ?? 0 };
    for (const r of m ?? []) u[r.category_id] = { work: u[r.category_id]?.work ?? 0, meeting: (u[r.category_id]?.meeting ?? 0) + 1 };
    setUsage(u);
  }

  useEffect(() => {
    if (ready) void refreshUsage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, tree.length]);

  async function persist(p: () => PromiseLike<{ error?: { message: string } | null }>, label: string) {
    setBusy(label);
    setMsg(null);
    const res = await p();
    setBusy(null);
    if (res?.error) setMsg(res.error.message);
    else {
      invalidateCategories();
      await loadCategories(true);
      await refreshUsage();
    }
  }

  async function addL1() {
    const name = newL1.trim();
    if (!name) return;
    await persist(
      () => supabase.from("wl_categories").insert({ name }).then((r) => { setNewL1(""); return r; }),
      "l1",
    );
  }
  async function addL2(parent: string) {
    const name = newL2.trim();
    if (!name) return;
    await persist(
      () =>
        supabase
          .from("wl_categories")
          .insert({ parent_id: parent, name, code: newL2Code.trim() || null })
          .then((r) => { setNewL2(""); setNewL2Code(""); setAddingL2(null); return r; }),
      "l2",
    );
  }
  async function rename(c: Category) {
    const name = window.prompt("分类名称", c.name);
    if (!name || name === c.name) return;
    await persist(() => supabase.from("wl_categories").update({ name }).eq("id", c.id), "ren");
  }
  async function toggleActive(c: Category) {
    await persist(() => supabase.from("wl_categories").update({ active: !c.active }).eq("id", c.id), "act");
  }
  async function remove(c: Category, isL1: boolean) {
    const u = usage[c.id];
    if (u && (u.work > 0 || u.meeting > 0)) {
      alert(`该分类被 ${u.work} 条工作记录、${u.meeting} 场会议引用，不能删除。可改为"停用"。`);
      return;
    }
    if (isL1) {
      const kids = tree.find((t) => t.l1.id === c.id)?.children ?? [];
      if (kids.length > 0) {
        alert("该一级分类下还有二级分类，请先删除或移走二级分类。");
        return;
      }
    }
    if (!window.confirm(`确认删除分类「${c.name}」？`)) return;
    const { error } = await supabase.from("wl_categories").delete().eq("id", c.id);
    if (error) alert("删除失败：" + error.message);
    invalidateCategories();
    await loadCategories(true);
    await refreshUsage();
  }

  return (
    <div className="space-y-3">
      {msg && <p className="rounded bg-danger-soft p-2 text-xs text-danger">{msg}</p>}
      {tree.map(({ l1, children }) => (
        <section key={l1.id} className="wl-card-panel p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-medium">{l1.name}</span>
              {!l1.active && <span className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">已停用</span>}
            </div>
            <div className="flex items-center gap-1.5">
              <button className="rounded-full bg-black/[0.05] px-3 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-black/10"
                onClick={() => void toggleActive(l1)}>
                {l1.active ? "停用" : "启用"}
              </button>
              <button className="rounded-full bg-black/[0.05] px-3 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-black/10"
                onClick={() => void rename(l1)}>重命名</button>
              <button className="rounded-full bg-danger-soft px-3 py-1 text-xs font-medium text-danger transition-colors hover:bg-danger/15"
                onClick={() => void remove(l1, true)}>删除</button>
            </div>
          </div>

          <ul className="mt-3 space-y-1.5 border-l border-line pl-3">
            {children.map((c) => {
              const u = usage[c.id];
              const used = u ? u.work + u.meeting : 0;
              return (
                <li key={c.id} className="flex items-center justify-between rounded-panel bg-black/[0.02] px-3 py-2 text-sm">
                  <span className="flex items-center gap-2">
                    {c.code && <span className="rounded bg-brand-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand">{c.code}</span>}
                    {c.name}
                    {!c.active && <span className="wl-badge-neutral">停用</span>}
                    {used > 0 && <span className="text-xs text-ink-light">{u?.work}工作/{u?.meeting}会议</span>}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <button
                      className="rounded-full bg-black/[0.05] px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-black/10"
                      onClick={() => void toggleActive(c)}>
                      {c.active ? "停用" : "启用"}
                    </button>
                    <button
                      className="rounded-full bg-black/[0.05] px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-black/10"
                      onClick={() => void rename(c)}>重命名</button>
                    <button
                      className="rounded-full bg-danger-soft px-2.5 py-1 text-xs font-medium text-danger transition-colors disabled:cursor-not-allowed disabled:opacity-40 enabled:hover:bg-danger/15"
                      disabled={used > 0}
                      title={used > 0 ? `被 ${u?.work} 工作/${u?.meeting} 会议引用，不可删除` : ""}
                      onClick={() => void remove(c, false)}>
                      删除
                    </button>
                  </span>
                </li>
              );
            })}
            {addingL2 === l1.id ? (
              <li className="flex flex-wrap items-center gap-1">
                <input value={newL2Code} onChange={(e) => setNewL2Code(e.target.value)}
                  placeholder="编码(可选)" className="w-24 rounded-control border border-line px-2.5 py-1.5 text-xs focus:border-brand" />
                <input autoFocus value={newL2} onChange={(e) => setNewL2(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addL2(l1.id)}
                  placeholder="二级名称" className="w-40 rounded-control border border-line px-2.5 py-1.5 text-xs focus:border-brand" />
                <button className="text-xs text-success underline" disabled={busy === "l2"} onClick={() => void addL2(l1.id)}>保存</button>
                <button className="text-xs text-ink-light underline" onClick={() => setAddingL2(null)}>取消</button>
              </li>
            ) : (
              <li>
                <button className="text-xs text-ink-secondary underline" onClick={() => { setAddingL2(l1.id); setNewL2(""); setNewL2Code(""); }}>
                  + 新建二级
                </button>
              </li>
            )}
          </ul>
        </section>
      ))}

      <section className="rounded-card border border-dashed border-line bg-card p-5">
        <div className="flex items-center gap-2">
          <input value={newL1} onChange={(e) => setNewL1(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addL1()}
            placeholder="新一级分类名称" className="rounded-panel border border-line px-3 py-2 text-sm focus:border-brand" />
          <button onClick={addL1} className="rounded-panel bg-brand px-3 py-1.5 text-sm text-white">新建一级</button>
        </div>
      </section>

      <p className="text-xs text-ink-light">
        停用的分类不出现在新建选项中，历史记录保留；被工作或会议引用、以及下有二级的一级分类不可删除。
      </p>
    </div>
  );
}

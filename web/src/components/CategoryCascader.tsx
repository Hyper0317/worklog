"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { invalidateCategories, loadCategories, useCategories } from "@/lib/db/useCategories";
import { Select } from "@/components/Select";

export function CategoryCascader({
  l1,
  l2,
  onChange,
  compact = false,
  allowCreate = false,
}: {
  l1: string;
  l2: string;
  onChange: (l1Id: string, l2Id: string) => void;
  compact?: boolean;
  allowCreate?: boolean;
}) {
  const { tree } = useCategories();
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [innerL1, setInnerL1] = useState(l1);

  // 父级反推（编辑回填、L2 已选）时同步；本地选择优先
  const effL1 = l2 || !innerL1 ? l1 : innerL1;
  const l1Node = useMemo(() => tree.find((t) => t.l1.id === effL1), [tree, effL1]);

  useEffect(() => {
    if (l1) setInnerL1(l1);
  }, [l1]);

  async function createL2() {
    const name = newName.trim();
    if (!name || !effL1) return;
    setBusy(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("wl_categories")
      .insert({ parent_id: effL1, name })
      .select()
      .single();
    setBusy(false);
    if (!error && data) {
      invalidateCategories();
      await loadCategories(true);
      setInnerL1(effL1);
      onChange(effL1, data.id);
      setNewName("");
      setCreating(false);
    }
  }

  return (
    <div className={compact ? "flex flex-wrap items-center gap-2" : "space-y-2"}>
      <div className={compact ? "min-w-[130px] flex-1" : ""}>
        <Select
          ariaLabel="一级分类"
          size={compact ? "sm" : "md"}
          value={effL1}
          placeholder="一级分类"
          options={tree
            .filter((t) => t.l1.active || t.l1.id === effL1)
            .map((t) => ({
              value: t.l1.id,
              label: t.l1.active ? t.l1.name : `${t.l1.name}（已停用）`,
              disabled: !t.l1.active,
            }))}
          onChange={(v) => { setInnerL1(v); onChange(v, ""); }}
        />
      </div>

      <div className={compact ? "min-w-[130px] flex-1" : ""}>
        <Select
          ariaLabel="二级分类"
          size={compact ? "sm" : "md"}
          value={l2}
          placeholder="二级分类"
          disabled={!effL1}
          options={(l1Node?.children ?? [])
            .filter((c) => c.active || c.id === l2)
            .map((c) => ({
              value: c.id,
              label: `${c.code ? `${c.code} · ` : ""}${c.name}${c.active ? "" : "（已停用）"}`,
              disabled: !c.active,
            }))}
          onChange={(v) => onChange(effL1, v)}
        />
      </div>

      {allowCreate && effL1 && !creating && (
        <button
          type="button"
          className="text-xs text-ink-secondary underline"
          onClick={() => setCreating(true)}
        >
          + 新建二级
        </button>
      )}
      {allowCreate && creating && (
        <span className="flex items-center gap-1">
          <input
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), createL2())}
            placeholder="二级名称"
            className="rounded border border-line px-2 py-1 text-sm"
          />
          <button type="button" onClick={createL2} disabled={busy} className="text-xs text-success font-medium hover:underline">
            保存
          </button>
          <button type="button" onClick={() => setCreating(false)} className="text-xs text-ink-light underline">
            取消
          </button>
        </span>
      )}
    </div>
  );
}

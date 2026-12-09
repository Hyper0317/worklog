"use client";

import { useEffect, useState } from "react";
import type { Database } from "@/types/database";
import { createClient } from "@/lib/supabase/client";

export type Category =
  Database["public"]["Tables"]["wl_categories"]["Row"];

export type CategoryTree = {
  l1: Category;
  children: Category[];
};

let cache: { tree: CategoryTree[]; l2: Category[]; byId: Map<string, Category> } | null = null;
const listeners = new Set<() => void>();

export async function loadCategories(force = false) {
  if (cache && !force) return cache;
  const supabase = createClient();
  const { data } = await supabase
    .from("wl_categories")
    .select("*")
    .order("sort_order")
    .order("name");
  const all = (data ?? []) as Category[];
  const l1 = all.filter((c) => !c.parent_id);
  const l2 = all.filter((c) => c.parent_id);
  const byId = new Map(all.map((c) => [c.id, c]));
  const tree: CategoryTree[] = l1.map((p) => ({
    l1: p,
    children: l2.filter((c) => c.parent_id === p.id).sort((a, b) => a.sort_order - b.sort_order),
  }));
  cache = { tree, l2, byId };
  listeners.forEach((fn) => fn());
  return cache;
}

export function invalidateCategories() {
  cache = null;
}

export function useCategories() {
  const [state, setState] = useState(cache);

  useEffect(() => {
    let active = true;
    const fn = () => active && setState(cache);
    listeners.add(fn);
    if (!cache) void loadCategories().then((c) => active && setState(c));
    else setState(cache);
    return () => {
      active = false;
      listeners.delete(fn);
    };
  }, []);

  return {
    tree: state?.tree ?? [],
    l2: state?.l2 ?? [],
    byId: state?.byId ?? new Map<string, Category>(),
    ready: !!state,
  };
}

export function categoryPath(byId: Map<string, Category>, id: string | null | undefined) {
  if (!id) return null;
  const l2 = byId.get(id);
  if (!l2) return null;
  const l1 = l2.parent_id ? byId.get(l2.parent_id) : null;
  return { l1: l1?.name ?? "", l2: l2.name, l2Code: l2.code };
}

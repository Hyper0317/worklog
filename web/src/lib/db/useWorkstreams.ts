"use client";

import { useEffect, useState } from "react";
import type { Database } from "@/types/database";
import { createClient } from "@/lib/supabase/client";

type Workstream =
  Database["public"]["Tables"]["wl_workstreams"]["Row"];

let cache: Workstream[] | null = null;

export function useWorkstreams() {
  const [items, setItems] = useState<Workstream[]>(cache ?? []);

  useEffect(() => {
    if (cache) return;
    const supabase = createClient();
    supabase
      .from("wl_workstreams")
      .select("*")
      .eq("active", true)
      .order("sort_order")
      .then(({ data }) => {
        if (data) {
          cache = data;
          setItems(data);
        }
      });
  }, []);

  return items;
}

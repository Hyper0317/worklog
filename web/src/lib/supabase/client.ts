import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";

let browserClient: SupabaseClient<Database> | undefined;

export function createClient(): SupabaseClient<Database> {
  browserClient ??= createBrowserClient<Database>(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
  ) as unknown as SupabaseClient<Database>;
  return browserClient;
}

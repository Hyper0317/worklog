import type { Database } from "@/types/database";

type Workstream =
  Database["public"]["Tables"]["wl_workstreams"]["Row"];

export type WorkRecordRow =
  Database["public"]["Tables"]["wl_work_records"]["Row"] & {
    wl_workstreams: Pick<Workstream, "code" | "name" | "department" | "id_code"> | null;
  };

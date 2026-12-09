import type { Database } from "@/types/database";

export type WorkRecordRow =
  Database["public"]["Tables"]["wl_work_records"]["Row"];

type SortableWorkRecord = Pick<
  WorkRecordRow,
  "id" | "created_at" | "display_id" | "work_date"
>;

export function compareWorkRecordsNewestFirst(
  a: SortableWorkRecord,
  b: SortableWorkRecord,
) {
  const dateOrder = b.work_date.localeCompare(a.work_date);
  if (dateOrder !== 0) return dateOrder;

  const aNumber = /^\d+$/.test(a.display_id) ? Number(a.display_id) : null;
  const bNumber = /^\d+$/.test(b.display_id) ? Number(b.display_id) : null;
  if (aNumber !== null && bNumber !== null && aNumber !== bNumber) {
    return bNumber - aNumber;
  }

  const displayOrder = b.display_id.localeCompare(a.display_id);
  if (displayOrder !== 0) return displayOrder;

  const createdOrder = b.created_at.localeCompare(a.created_at);
  return createdOrder !== 0 ? createdOrder : b.id.localeCompare(a.id);
}

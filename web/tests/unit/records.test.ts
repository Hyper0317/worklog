import { describe, expect, it } from "vitest";
import { compareWorkRecordsNewestFirst } from "@/lib/db/records";

function record(display_id: string, work_date = "2026-12-09", created_at = "2026-12-09T00:00:00Z") {
  return { id: display_id, created_at, display_id, work_date };
}

describe("工作记录排序", () => {
  it("同一天按编号数值降序，较大的编号在上", () => {
    const rows = [record("26120901"), record("26120902")];
    expect(rows.sort(compareWorkRecordsNewestFirst).map((r) => r.display_id))
      .toEqual(["26120902", "26120901"]);
  });

  it("日期整体降序，日期内再按编号降序", () => {
    const rows = [
      record("26120801", "2026-12-08"),
      record("26120901"),
      record("26120902"),
    ];
    expect(rows.sort(compareWorkRecordsNewestFirst).map((r) => r.display_id))
      .toEqual(["26120902", "26120901", "26120801"]);
  });

  it("超过 99 后按数值而非文本排序", () => {
    const rows = [record("26120999"), record("261209100")];
    expect(rows.sort(compareWorkRecordsNewestFirst).map((r) => r.display_id))
      .toEqual(["261209100", "26120999"]);
  });
});

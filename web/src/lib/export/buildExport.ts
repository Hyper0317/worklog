import { zipSync, strToU8 } from "fflate";
import { createClient } from "@/lib/supabase/client";
import type { Stats } from "@/lib/db/stats";

export type ExportRange = {
  kind: "month" | "quarter" | "year";
  label: string; // YYYY-MM / YYYY-Qn / YYYY
  from: string;
  to: string;
};

const README_TEMPLATE = `# WorkLog 数据导出包

## 字段含义
- work-records.json：工作记录。display_id 为 8 位纯数字（YYMMDD + 当日 2 位流水），如 26112801；创建后不可修改，修改 work_date 不会重新生成编号。category_id 对应 categories 中的二级分类。
- meetings.json：会议记录，仅含日期、会议名称、二级分类 category_id、时长（分钟）；无法推断行动项或关闭率。
- photos.json：照片元数据与说明，不含图片二进制。
- snapshot.json：统计快照，口径与系统统计页完全一致；categories.json 等价信息也在其中。

## 分类
分类为两级：一级（体系/POP/其他）→ 二级（1.1 SEMI认证、2.1 质量月…）。二级可带可选编码 code（1.1/POP），仅用于汇报口径与会议粘贴识别，不参与编号。被记录引用的分类不可删除。

## 时区与周
全系统业务日期按 Asia/Shanghai；周次为 ISO 周（周一开始）。

## 统计口径
- 工作记录数含全部状态，"取消"单独计数。
- 会议按一级分类聚合占比，分母 = 全部会议时长（含其他），占比经四舍五入合计可能非 100%。
- 每 10 会议小时核心成果数 = 核心成果数 ÷ (会议分钟/60) × 10；会议时长为 0 时为 N/A。

## 建议的 Codex 汇报指令
请基于本数据包生成[周报/月度汇报/季度汇报/年度述职]：
1. 先按一级/二级分类归纳各主线进展，突出 highlight_level 为"核心成果"的事项；
2. 用会议投入（次数/时长/一级占比）对照核心成果密度；
3. 区分事实（action/result 原文）与建议，不要编造数据包中没有的成果或数字；
4. 引用具体记录时标注 display_id。
`;

export async function buildExport(range: ExportRange): Promise<Blob> {
  const supabase = createClient();

  const [workRes, meetingRes, photoRes, catRes, statsRes] = await Promise.all([
    supabase
      .from("wl_work_records")
      .select("*")
      .is("archived_at", null)
      .gte("work_date", range.from)
      .lte("work_date", range.to)
      .order("work_date", { ascending: false }),
    supabase
      .from("wl_meetings")
      .select("meeting_date,meeting_name,category_id,duration_minutes")
      .is("archived_at", null)
      .gte("meeting_date", range.from)
      .lte("meeting_date", range.to)
      .order("meeting_date"),
    supabase
      .from("wl_photos")
      .select("id,work_record_id,storage_path,size_bytes,caption,created_at"),
    supabase.from("wl_categories").select("*").order("sort_order"),
    supabase.rpc("fn_wl_get_stats", { p_from: range.from, p_to: range.to }),
  ]);

  const errors = [workRes.error, meetingRes.error, photoRes.error, catRes.error, statsRes.error]
    .filter(Boolean)
    .map((e) => e!.message);
  if (errors.length) throw new Error(errors.join("; "));

  const snapshot = {
    exported_at: new Date().toISOString(),
    range,
    stats: statsRes.data as Stats,
    categories: catRes.data,
  };

  const files: Record<string, Uint8Array> = {
    "snapshot.json": strToU8(JSON.stringify(snapshot, null, 2)),
    "work-records.json": strToU8(JSON.stringify(workRes.data, null, 2)),
    "meetings.json": strToU8(JSON.stringify(meetingRes.data, null, 2)),
    "photos.json": strToU8(JSON.stringify(photoRes.data, null, 2)),
    "README.md": strToU8(README_TEMPLATE),
  };

  const zipped = zipSync(files, { level: 6 });
  return new Blob([zipped], { type: "application/zip" });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

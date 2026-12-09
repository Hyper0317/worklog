import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  decodeCsvBytes,
  fileToMatrix,
  parseMatrix,
  summarize,
  textToMatrix,
  type L2Category,
} from "@/lib/import/parseMeetings";
import iconv from "iconv-lite";

const M = "2026-11";

// 模拟用户分类：体系(SEMI认证 1.1) / POP(POP项目 POP) / 其他(其他 OTHER)
const CATS: L2Category[] = [
  { id: "c1", name: "SEMI认证", code: "1.1", l1Name: "体系" },
  { id: "c2", name: "质量月活动", code: "2.1", l1Name: "体系" },
  { id: "cp", name: "POP项目与交付管理", code: "POP", l1Name: "POP" },
  { id: "co", name: "其他", code: "OTHER", l1Name: "其他" },
];
const P = (rows: string[][]) => parseMatrix(rows, M, CATS);

describe("文本切分与编码", () => {
  it("TSV 按制表符切列", () => {
    const rows = textToMatrix("2026-11-03\t例会\t1.1\t90");
    expect(rows[0]).toHaveLength(4);
  });

  it("CSV 处理引号与逗号", () => {
    const rows = textToMatrix('2026-11-03,"项目,周会",POP,60', ",");
    expect(rows[0]?.[1]).toBe("项目,周会");
  });

  it("UTF-8 BOM 被去除", () => {
    const bom = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode("abc")]);
    expect(decodeCsvBytes(bom)).toBe("abc");
  });

  it("GB18030 内容正确回退解码", () => {
    const gb = iconv.encode("2026-11-03,体系例会,1.1,90", "gb18030");
    expect(decodeCsvBytes(gb)).toBe("2026-11-03,体系例会,1.1,90");
  });
});

describe("表头与列定位", () => {
  it("按表头名称匹配乱序列，分类写编码", () => {
    const rows = textToMatrix("归属部门\t时长\t会议名称\t日期", "\t");
    const r = P([
      ["归属部门", "时长", "会议名称", "日期"],
      ["POP", "90", "评审会", "2026-11-05"],
    ]);
    expect(r.valid[0]).toMatchObject({
      category: "POP",
      l1Name: "POP",
      categoryName: "POP项目与交付管理",
      duration_minutes: 90,
      meeting_date: "2026-11-05",
    });
  });

  it("无表头时第三列写二级名称也能识别", () => {
    const r = P([["2026/11/3", "周会", "SEMI认证", "1.5小时"]]);
    expect(r.valid[0]).toMatchObject({
      meeting_date: "2026-11-03",
      category: "1.1",
      l1Name: "体系",
      duration_minutes: 90,
    });
  });

  it("跳过表头行与合计行", () => {
    const r = P([
      ["日期", "会议名称", "归属部门", "会议时长"],
      ["2026-11-03", "例会", "1.1", "60"],
      ["合计", "", "", "120"],
      ["", "", "", ""],
    ]);
    expect(r.valid).toHaveLength(1);
    expect(r.skippedNonData).toBe(2);
  });
});

describe("日期归一化", () => {
  it("支持 YYYY/M/D 与 11月3日", () => {
    const r = P([
      ["2026/11/3", "a", "POP", "30"],
      ["11月5日", "b", "POP", "30"],
    ]);
    expect(r.valid.map((v) => v.meeting_date)).toEqual(["2026-11-03", "2026-11-05"]);
  });

  it("跨月日期判为错误行", () => {
    const r = P([["2026-12-01", "跨月", "POP", "30"]]);
    expect(r.errors[0]?.reason).toContain("不在 2026-11");
  });

  it("坏日期进错误行", () => {
    const r = P([["not-a-date", "x", "POP", "30"]]);
    expect(r.errors[0]?.reason).toContain("日期");
  });
});

describe("时长归一化", () => {
  it.each([
    ["90", 90],
    ["90分钟", 90],
    ["1.5小时", 90],
    ["1:30", 90],
    ["60min", 60],
  ])("%s -> %i 分钟", (raw, min) => {
    const r = P([["2026-11-03", "a", "POP", raw]]);
    expect(r.valid[0]?.duration_minutes).toBe(min);
  });

  it("0/空/负数进错误行", () => {
    for (const dur of ["0", "", "-30"]) {
      const r = P([["2026-11-03", "a", "POP", dur]]);
      expect(r.errors).toHaveLength(1);
    }
  });
});

describe("二级分类解析", () => {
  it("编码忽略大小写、名称精确匹配", () => {
    const r = P([
      ["2026-11-03", "a", "1.1", "30"],
      ["2026-11-04", "b", "pop", "30"],
      ["2026-11-05", "c", "其他", "30"],
    ]);
    expect(r.valid.map((v) => v.category)).toEqual(["1.1", "POP", "OTHER"]);
    expect(r.valid.map((v) => v.l1Name)).toEqual(["体系", "POP", "其他"]);
  });

  it("只写一级名称报错并给出提示", () => {
    const r = P([["2026-11-03", "a", "体系", "30"]]);
    expect(r.errors[0]?.reason).toContain("二级分类");
  });

  it("表外分类报错不归类", () => {
    const r = P([["2026-11-03", "a", "品质二部", "30"]]);
    expect(r.errors[0]?.reason).toContain("品质二部");
    expect(r.valid).toHaveLength(0);
  });
});

describe("汇总", () => {
  it("按一级分类计数与时长", () => {
    const r = P([
      ["2026-11-02", "a", "1.1", "60"],
      ["2026-11-03", "b", "2.1", "30"],
      ["2026-11-04", "c", "POP", "90"],
    ]);
    const s = summarize(r);
    expect(s.totalRows).toBe(3);
    expect(s.totalMinutes).toBe(180);
    expect(s.byL1).toContainEqual({ name: "体系", count: 2, minutes: 90 });
    expect(s.byL1).toContainEqual({ name: "POP", count: 1, minutes: 90 });
  });
});

describe("xlsx 文件入口", () => {
  it("读取首表并解析，含合计行跳过", async () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ["日期", "会议名称", "二级分类", "会议时长"],
      ["2026-11-02", "体系例会", "1.1", 60],
      ["2026-11-04", "POP 评审", "POP", "1:30"],
      ["合计", "", "", 150],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "11月");
    const out = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const file = { name: "m.xlsx", arrayBuffer: async () => out };
    const matrix = await fileToMatrix(file);
    const r = P(matrix);
    expect(r.valid).toHaveLength(2);
    expect(r.valid[1]?.duration_minutes).toBe(90);
    expect(r.skippedNonData).toBe(1);
  });
});

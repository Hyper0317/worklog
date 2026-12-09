// 月度会议导入解析器（规格 6.3、技术协议 02 第 6 章）
// 纯函数，浏览器与 Node 均可运行；全部错误行进 errors，绝不静默丢弃。

export type L2Category = {
  id: string;
  name: string;
  code: string | null;
  l1Name: string;
};

export type Department = "体系管理" | "POP" | "跨部门";

export type ParsedValid = {
  rowNo: number;
  meeting_date: string; // YYYY-MM-DD
  meeting_name: string;
  category: string; // 提交给 RPC 的规范值（二级 code 或名称）
  categoryName: string;
  l1Name: string;
  duration_minutes: number;
};

export type ParsedError = {
  rowNo: number;
  raw: string[];
  reason: string;
};

export type ParseResult = {
  valid: ParsedValid[];
  errors: ParsedError[];
  skippedNonData: number;
};

const DEPT_MAP: Record<string, Department> = {
  体系管理: "体系管理",
  体系: "体系管理",
  体系部: "体系管理",
  质量管理体系: "体系管理",
  pop: "POP",
  跨部门: "跨部门",
};

const HEADER_HINTS = {
  date: ["日期", "时间", "会议日期"],
  name: ["会议名称", "名称", "会议", "议题"],
  dept: ["归属部门", "二级分类", "分类", "部门", "组织部门"],
  dur: ["会议时长", "时长", "历时", "时间长度"],
};

export function decodeCsvBytes(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const slice = bytes.subarray(0, 3);
  const hasBom =
    slice[0] === 0xef && slice[1] === 0xbb && slice[2] === 0xbf;
  const body = hasBom ? bytes.subarray(3) : bytes;

  const strict = new TextDecoder("utf-8", { fatal: true });
  try {
    return strict.decode(body);
  } catch {
    return new TextDecoder("gb18030").decode(body);
  }
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === "," || ch === "\t") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export function textToMatrix(text: string, delimiter?: string): string[][] {
  const normalized = text.replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  if (!normalized) return [];
  const firstLine = normalized.split("\n", 1)[0] ?? "";
  const sep = delimiter ?? (firstLine.includes("\t") ? "\t" : ",");
  return normalized
    .split("\n")
    .map((line) => (sep === "\t" ? line.split("\t") : splitCsvLine(line)))
    .map((row) => row.map((c) => c.trim()));
}

function looksHeader(row: string[]): boolean {
  const joined = row.join("");
  return (
    HEADER_HINTS.date.some((h) => joined.includes(h)) &&
    (HEADER_HINTS.name.some((h) => joined.includes(h)) ||
      HEADER_HINTS.dur.some((h) => joined.includes(h)))
  );
}

function isTotalRow(row: string[]): boolean {
  const first = row[0] ?? "";
  if (/^(合计|总计|小计)/.test(first)) return true;
  // 日期列为空且唯一像数字的列带"小时/分钟/合计"语境
  if (!row[0] && /合计|总计/.test(row.join(""))) return true;
  return false;
}

function isBlank(row: string[]): boolean {
  return row.every((c) => !c || !c.trim());
}

function detectColumns(rows: string[][]): {
  map: { date: number; name: number; dept: number; dur: number };
  dataStart: number;
} {
  // 前 5 行内找表头
  for (let i = 0; i < Math.min(5, rows.length); i++) {
    const row = rows[i]!;
    if (!looksHeader(row)) continue;
    const find = (hints: string[]) =>
      row.findIndex((cell) => hints.some((h) => cell.includes(h)));
    const date = find(HEADER_HINTS.date);
    const name = find(HEADER_HINTS.name);
    const dept = find(HEADER_HINTS.dept);
    const dur = find(HEADER_HINTS.dur);
    if (date >= 0 && name >= 0 && dept >= 0 && dur >= 0) {
      return { map: { date, name, dept, dur }, dataStart: i + 1 };
    }
  }
  return {
    map: { date: 0, name: 1, dept: 2, dur: 3 },
    dataStart: 0,
  };
}

export function parseDate(raw: string, targetMonth: string): string {
  const s = raw.replace(/\s+/g, "");
  let m: RegExpMatchArray | null;
  const year = Number(targetMonth.slice(0, 4));

  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) {
    return fmt(Number(m[1]), Number(m[2]), Number(m[3]));
  }
  if ((m = s.match(/^(\d{1,2})月(\d{1,2})[日号]?$/))) {
    return fmt(year, Number(m[1]), Number(m[2]));
  }
  // Excel 序列号（兜底，xlsx raw:false 已基本规避）
  if (/^\d{5}$/.test(s)) {
    const n = Number(s);
    const d = new Date(Date.UTC(1899, 11, 30) + n * 86400000);
    return d.toISOString().slice(0, 10);
  }
  throw new Error(`无法识别的日期：${raw || "(空)"}`);
}

function fmt(y: number, mo: number, d: number): string {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) {
    throw new Error(`日期超出合法范围：${y}-${mo}-${d}`);
  }
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function parseDuration(raw: string): number {
  const s = raw.replace(/\s+/g, "");
  if (!s) throw new Error("时长为空");
  let m: RegExpMatchArray | null;

  if ((m = s.match(/^(\d+(?:\.\d+)?)小时$/))) {
    return Math.round(Number(m[1]) * 60);
  }
  if ((m = s.match(/^(\d+(?:\.\d+)?)h(our)?s?$/i))) {
    return Math.round(Number(m[1]) * 60);
  }
  if ((m = s.match(/^(\d{1,3}):([0-5]?\d)$/))) {
    return Number(m[1]) * 60 + Number(m[2]);
  }
  if ((m = s.match(/^(\d+)分钟?$/))) {
    return Number(m[1]);
  }
  if ((m = s.match(/^(\d+)min$/i))) {
    return Number(m[1]);
  }
  if ((m = s.match(/^\d+$/))) {
    return Number(m[0]);
  }
  throw new Error(`无法识别的时长：${raw}`);
}

export function normalizeDepartment(raw: string): Department {
  const key = raw.replace(/\s+/g, "").toLowerCase();
  const d = DEPT_MAP[key];
  if (!d) throw new Error(`无法识别的部门：${raw || "(空)"}`);
  return d;
}

// 按用户当前二级分类解析：优先 code（忽略大小写/空格），其次名称精确匹配
export function resolveCategory(
  raw: string,
  categories: L2Category[],
): L2Category {
  const key = raw.replace(/\s+/g, "").toLowerCase();
  if (!key) throw new Error("二级分类为空");
  const byCode = categories.find((c) => c.code && c.code.toLowerCase() === key);
  if (byCode) return byCode;
  const byName = categories.find((c) => c.name.trim() === raw.trim());
  if (byName) return byName;
  // 只写了一级名称（体系/POP/其他）给出更明确提示
  if (["体系", "体系管理", "pop", "其他", "跨部门"].includes(key)) {
    throw new Error(`请写具体二级分类（如 1.1/SEMI认证），不能只写一级：${raw}`);
  }
  throw new Error(`无法识别的二级分类：${raw}（可填编码如 1.1 或二级名称）`);
}

function monthBounds(yyyymm: string): [string, string] {
  const [y, mo] = yyyymm.split("-").map(Number) as [number, number];
  const first = new Date(Date.UTC(y, mo - 1, 1));
  const afterLast = new Date(Date.UTC(y, mo, 1));
  return [first.toISOString().slice(0, 10), afterLast.toISOString().slice(0, 10)];
}

export function parseMatrix(
  rows: string[][],
  targetMonth: string,
  categories: L2Category[],
): ParseResult {
  const result: ParseResult = { valid: [], errors: [], skippedNonData: 0 };
  if (rows.length === 0) return result;

  const { map, dataStart } = detectColumns(rows);
  const [firstDay, afterLast] = monthBounds(targetMonth);

  for (let i = dataStart; i < rows.length; i++) {
    const row = rows[i]!;
    const rowNo = i + 1;
    if (isBlank(row)) {
      result.skippedNonData++;
      continue;
    }
    if (isTotalRow(row) || looksHeader(row)) {
      result.skippedNonData++;
      continue;
    }

    const rawDate = row[map.date] ?? "";
    const rawName = row[map.name] ?? "";
    const rawDept = row[map.dept] ?? "";
    const rawDur = row[map.dur] ?? "";

    try {
      const name = rawName.trim();
      if (!name) throw new Error("会议名称为空");
      const date = parseDate(rawDate, targetMonth);
      if (date < firstDay || date >= afterLast) {
        throw new Error(`日期不在 ${targetMonth} 内：${date}`);
      }
      const cat = resolveCategory(rawDept, categories);
      const duration = parseDuration(rawDur);
      if (duration <= 0) throw new Error("时长必须大于 0");
      result.valid.push({
        rowNo, meeting_date: date, meeting_name: name,
        category: cat.code ?? cat.name, categoryName: cat.name, l1Name: cat.l1Name,
        duration_minutes: duration,
      });
    } catch (e) {
      result.errors.push({
        rowNo,
        raw: [rawDate, rawName, rawDept, rawDur],
        reason: e instanceof Error ? e.message : String(e),
      });
    }
  }
  return result;
}

export function summarize(parsed: ParseResult) {
  const byL1 = new Map<string, { count: number; minutes: number }>();
  for (const v of parsed.valid) {
    const cur = byL1.get(v.l1Name) ?? { count: 0, minutes: 0 };
    cur.count++;
    cur.minutes += v.duration_minutes;
    byL1.set(v.l1Name, cur);
  }
  return {
    totalRows: parsed.valid.length,
    totalMinutes: parsed.valid.reduce((s, v) => s + v.duration_minutes, 0),
    errorRows: parsed.errors.length,
    skipped: parsed.skippedNonData,
    byL1: [...byL1.entries()].map(([name, v]) => ({ name, ...v })),
  };
}

// 文件入口：.csv/.txt 走编码探测与自研切分；.xlsx/.xls 走 SheetJS（取首表）
export async function fileToMatrix(file: File | { name: string; arrayBuffer(): Promise<ArrayBuffer> }): Promise<string[][]> {
  const name = file.name.toLowerCase();
  const buf = await file.arrayBuffer();
  if (name.endsWith(".csv") || name.endsWith(".txt")) {
    return textToMatrix(decodeCsvBytes(buf));
  }
  const XLSX = await import("xlsx");
  const wb = XLSX.read(buf, { type: "array" });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return [];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[firstSheetName]!, {
    header: 1,
    raw: false,
    defval: "",
  });
  return rows.map((row) => row.map((c) => String(c ?? "").trim()));
}

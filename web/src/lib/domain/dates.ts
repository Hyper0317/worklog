// 全系统按 Asia/Shanghai 处理业务日期；date 类型无时区，禁止 new Date(str) 解析业务日期

export function todayBeijing(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function monthFirstDay(yyyymm: string): string {
  return `${yyyymm}-01`;
}

export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1 + months, d ?? 1));
  return dt.toISOString().slice(0, 10);
}

export function monthRange(yyyymm: string): [string, string] {
  const first = monthFirstDay(yyyymm);
  return [first, addMonths(first, 1)];
}

export function quarterRange(year: number, q: 1 | 2 | 3 | 4): [string, string] {
  const first = `${year}-${String(q * 3 - 2).padStart(2, "0")}-01`;
  return [first, addMonths(first, 3)];
}

export function yearRange(year: number): [string, string] {
  return [`${year}-01-01`, `${year + 1}-01-01`];
}

export function formatDateCN(date: string): string {
  const [y, m, d] = date.split("-");
  return `${y}年${Number(m)}月${Number(d)}日`;
}

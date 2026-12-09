import { addMonths } from "@/lib/domain/dates";

export type Stats = {
  period: { from: string; to: string };
  work_total: number;
  work_cancelled: number;
  work_completed: number;
  highlight_key: number;
  highlight_core: number;
  meetings_count: number;
  meetings_minutes: number;
  meetings_by_l1: {
    category: string;
    count: number;
    minutes: number;
    share: number;
  }[];
  core_per_10h: number | null;
  by_category: {
    l1_code: string | null;
    l1_name: string | null;
    l2_code: string | null;
    l2_name: string;
    work_total: number;
    work_completed: number;
    highlight_key: number;
    highlight_core: number;
  }[];
};

export function inclusiveMonthEnd(firstDay: string): string {
  const exclusive = addMonths(firstDay, 1);
  const [y, m, d] = exclusive.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

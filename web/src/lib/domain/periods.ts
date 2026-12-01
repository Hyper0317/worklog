import dayjs from "dayjs";
import isoWeek from "dayjs/plugin/isoWeek";
import { todayBeijing } from "./dates";

dayjs.extend(isoWeek);

export function isoWeekRange(date = todayBeijing()): [string, string] {
  const d = dayjs(date);
  return [d.isoWeekday(1).format("YYYY-MM-DD"), d.isoWeekday(7).format("YYYY-MM-DD")];
}

export function currentMonth(): string {
  return todayBeijing().slice(0, 7);
}

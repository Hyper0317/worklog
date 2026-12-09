"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icon";

// iOS 风月历选择器（顶部切年月 + 日历网格）
// value/onChange 用 YYYY-MM-DD

const WEEK_LABELS = ["日", "一", "二", "三", "四", "五", "六"];

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function DateWheelPicker({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const selected = value ? new Date(`${value}T00:00:00`) : null;
  const today = new Date();

  const [view, setView] = useState(() => ({
    year: selected?.getFullYear() ?? today.getFullYear(),
    month: selected?.getMonth() ?? today.getMonth(), // 0-based
  }));

  function openPicker() {
    const base = selected ?? today;
    setView({ year: base.getFullYear(), month: base.getMonth() });
    setOpen(true);
  }

  function shiftMonth(delta: number) {
    setView((v) => {
      const d = new Date(v.year, v.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  // 生成日历格子：前置空白 + 当月每日
  const cells = useMemo(() => {
    const firstDay = new Date(view.year, view.month, 1).getDay();
    const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
    const out: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) out.push(null);
    for (let d = 1; d <= daysInMonth; d++) out.push(d);
    return out;
  }, [view]);

  function closePicker(restoreFocus = true) {
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => dialogRef.current?.focus());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      closePicker();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [open]);

  function chooseDay(day: number) {
    onChange(`${view.year}-${pad(view.month + 1)}-${pad(day)}`);
    closePicker();
  }

  const selectedKey = selected
    ? `${selected.getFullYear()}-${selected.getMonth()}-${selected.getDate()}`
    : "";

  const display = value || "请选择日期";
  const hasValue = !!value;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label="选择日期"
        onClick={openPicker}
        className={`flex w-full items-center justify-between rounded-panel border px-3.5 py-3 text-[15px] font-semibold transition-all ${
          hasValue ? "border-brand-100 bg-brand-50 text-brand" : "border-line bg-white text-ink"
        } ${error ? "border-danger" : ""}`}
      >
        <span className="flex items-center gap-2">
          <Icon name="meetings" size={17} className={hasValue ? "text-brand" : "text-ink-light"} />
          {display}
        </span>
        <span className="text-lg leading-none text-ink-light">›</span>
      </button>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}

      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 animate-fade-in sm:items-center"
          onMouseDown={(e) => e.target === e.currentTarget && closePicker()}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="选择日期"
            tabIndex={-1}
            className="w-full max-w-sm rounded-card bg-card shadow-float animate-modal-up sm:max-h-[90vh] sm:overflow-hidden"
          >
            {/* 顶部：上一月 / 年月 / 下一月 */}
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
              <button
                type="button"
                aria-label="上一月"
                onClick={() => shiftMonth(-1)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-black/5"
              >
                ‹
              </button>
              <span className="text-[16px] font-bold tracking-[-0.2px]">
                {view.year}年 {view.month + 1}月
              </span>
              <button
                type="button"
                aria-label="下一月"
                onClick={() => shiftMonth(1)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-black/5"
              >
                ›
              </button>
            </div>

            {/* 星期表头 */}
            <div className="grid grid-cols-7 px-3 pt-3 text-center text-xs text-ink-light">
              {WEEK_LABELS.map((w) => (
                <div key={w} className="py-1">{w}</div>
              ))}
            </div>

            {/* 日期网格 */}
            <div className="grid grid-cols-7 gap-y-1 px-3 pb-3 pt-1">
              {cells.map((day, i) => {
                if (day === null) return <div key={`e${i}`} />;
                const key = `${view.year}-${view.month}-${day}`;
                const isSel = key === selectedKey;
                const isToday =
                  today.getFullYear() === view.year &&
                  today.getMonth() === view.month &&
                  today.getDate() === day;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => chooseDay(day)}
                    className={`mx-auto flex h-10 w-10 items-center justify-center rounded-full text-[15px] transition-all ${
                      isSel
                        ? "bg-brand font-bold text-white shadow-soft"
                        : isToday
                          ? "bg-brand-50 font-semibold text-brand"
                          : "text-ink hover:bg-black/5"
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>

            {/* 底部操作 */}
            <div className="flex items-center justify-between border-t border-line px-5 py-3">
              <button
                type="button"
                onClick={() => closePicker()}
                className="text-[14px] text-ink-secondary"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange(`${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`);
                  closePicker();
                }}
                className="rounded-full bg-brand px-5 py-1.5 text-[14px] font-semibold text-white"
              >
                今天
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

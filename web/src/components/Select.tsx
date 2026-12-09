"use client";

import { useEffect, useId, useRef, useState } from "react";

export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

function nextEnabledIndex(options: SelectOption[], start: number, delta: 1 | -1) {
  if (options.length === 0) return -1;
  for (let step = 1; step <= options.length; step += 1) {
    const index = (start + delta * step + options.length) % options.length;
    if (!options[index]?.disabled) return index;
  }
  return -1;
}

// 自定义下拉：半透明玻璃控件与弹层 / 选项居中 / 选中淡蓝胶囊
export function Select({
  value,
  options,
  onChange,
  placeholder = "请选择",
  ariaLabel,
  size = "md",
  pill = false,
  disabled = false,
}: {
  value: string;
  options: SelectOption[];
  onChange: (v: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  size?: "sm" | "md";
  pill?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const listboxId = useId();

  const current = options.find((o) => o.value === value);
  const isSm = size === "sm";

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  useEffect(() => {
    if (!open) return;
    const selectedIndex = options.findIndex((o) => o.value === value && !o.disabled);
    const firstEnabled = nextEnabledIndex(options, -1, 1);
    const initialIndex = selectedIndex >= 0 ? selectedIndex : firstEnabled;
    setActiveIndex(initialIndex);
    if (initialIndex >= 0) {
      requestAnimationFrame(() => optionRefs.current[initialIndex]?.focus());
    }
  }, [open, options, value]);

  function close(restoreFocus = false) {
    setOpen(false);
    if (restoreFocus) requestAnimationFrame(() => triggerRef.current?.focus());
  }

  function moveActive(delta: 1 | -1) {
    const next = nextEnabledIndex(options, activeIndex, delta);
    if (next < 0) return;
    setActiveIndex(next);
    optionRefs.current[next]?.focus();
  }

  function choose(option: SelectOption) {
    if (option.disabled) return;
    onChange(option.value);
    close(true);
  }

  return (
    <div ref={ref} className="relative">
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-controls={listboxId}
        aria-expanded={open}
        aria-haspopup="listbox"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && open) {
            e.preventDefault();
            close(true);
          } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={`wl-glass-control flex w-full items-center justify-between gap-2 whitespace-nowrap border text-ink disabled:cursor-not-allowed disabled:opacity-40 ${
          pill
            ? isSm
              ? "h-[42px] rounded-full px-3.5 text-sm"
              : "h-[50px] rounded-full px-4 text-sm"
            : isSm
              ? "rounded-panel px-2.5 py-2 text-sm"
              : "rounded-panel px-3.5 py-3 text-[15px]"
        }`}
      >
        <span className={`min-w-0 flex-1 truncate text-left ${current ? "" : "text-ink-light"}`}>
          {current ? current.label : placeholder}
        </span>
        <svg
          width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
          strokeLinecap="round" strokeLinejoin="round"
          className={`shrink-0 text-ink-secondary transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              moveActive(e.key === "ArrowDown" ? 1 : -1);
            } else if (e.key === "Home" || e.key === "End") {
              e.preventDefault();
              const index = nextEnabledIndex(
                options,
                e.key === "Home" ? -1 : options.length,
                e.key === "Home" ? 1 : -1,
              );
              if (index >= 0) {
                setActiveIndex(index);
                optionRefs.current[index]?.focus();
              }
            } else if (e.key === "Escape") {
              e.preventDefault();
              close(true);
            } else if ((e.key === "Enter" || e.key === " ") && activeIndex >= 0) {
              e.preventDefault();
              const option = options[activeIndex];
              if (option) choose(option);
            }
          }}
          className="wl-glass-popover absolute left-0 right-0 top-full z-50 mt-1.5 max-h-72 min-w-full overflow-y-auto rounded-panel border p-1.5 wl-scroll animate-modal-up"
        >
          {options.map((o, index) => {
            const selected = o.value === value;
            return (
              <button
                key={`${o.value}-${index}`}
                ref={(node) => {
                  optionRefs.current[index] = node;
                }}
                type="button"
                role="option"
                aria-selected={selected}
                aria-disabled={o.disabled || undefined}
                disabled={o.disabled}
                tabIndex={-1}
                onFocus={() => setActiveIndex(index)}
                onClick={() => choose(o)}
                className={`flex w-full items-center justify-center rounded-control px-3 py-2 text-center text-sm transition-colors ${
                  selected
                    ? "bg-brand-50 font-semibold text-brand"
                    : "text-ink hover:bg-black/[0.04] focus-visible:bg-black/[0.04]"
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                {o.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

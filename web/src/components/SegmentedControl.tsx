"use client";

export type SegmentOption<T extends string> = {
  value: T;
  label: string;
};

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  size = "md",
  className = "",
}: {
  value: T;
  options: ReadonlyArray<SegmentOption<T>>;
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const activeIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const isSmall = size === "sm";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`wl-segmented ${className}`}
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
      }}
    >
      <span
        aria-hidden="true"
        className="wl-segmented-indicator"
        style={{
          width: `calc((100% - 8px) / ${options.length})`,
          transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
        }}
      />
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(option.value)}
            className={`wl-segmented-option ${
              isSmall
                ? "min-h-8 px-2.5 text-[13px]"
                : "min-h-10 px-3.5 text-sm"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

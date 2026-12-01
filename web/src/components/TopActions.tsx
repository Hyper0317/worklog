"use client";

import Link from "next/link";

export default function TopActions() {
  return (
    <div className="flex gap-2">
      <button
        onClick={() => window.dispatchEvent(new CustomEvent("wl:new-work"))}
        className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white"
      >
        新建工作
      </button>
      <Link
        href="/meetings"
        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium"
      >
        导入本月会议
      </Link>
    </div>
  );
}

import { Suspense } from "react";
import RecordsView from "@/components/records/RecordsView";

export default function Page() {
  return (
    <Suspense fallback={<p className="text-sm text-ink-light">正在加载工作记录…</p>}>
      <RecordsView />
    </Suspense>
  );
}

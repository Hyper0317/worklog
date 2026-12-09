export default function Loading() {
  return (
    <div className="space-y-4">
      <div className="h-6 w-32 animate-pulse rounded bg-black/[0.07]" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-card bg-black/[0.07]" />
        ))}
      </div>
      <div className="h-40 animate-pulse rounded-card bg-black/[0.07]" />
    </div>
  );
}

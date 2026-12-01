export default function Placeholder({ title }: { title: string }) {
  return (
    <div>
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-slate-400">建设中</p>
    </div>
  );
}

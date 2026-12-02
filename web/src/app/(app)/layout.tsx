import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Nav from "@/components/Nav";
import TopActions from "@/components/TopActions";
import { WorkDialogProvider } from "@/components/work/WorkDialogProvider";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // 邮箱由 middleware 鉴权后通过请求头传入，避免重复跨境请求
  const email = (await headers()).get("x-wl-user-email");
  if (email === null) redirect("/login");

  return (
    <WorkDialogProvider>
      <div className="flex min-h-screen">
        <Nav email={email ?? ""} />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-end border-b border-slate-200 bg-white px-6 py-3">
            <TopActions />
          </header>
          <div className="min-w-0 flex-1 p-6">{children}</div>
        </div>
      </div>
    </WorkDialogProvider>
  );
}

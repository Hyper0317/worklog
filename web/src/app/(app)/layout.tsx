"use client";

import Nav from "@/components/Nav";
import { AuthProvider, useAuthEmail } from "@/components/auth/AuthProvider";
import { WorkDialogProvider } from "@/components/work/WorkDialogProvider";

function AppChrome({ children }: { children: React.ReactNode }) {
  const email = useAuthEmail();
  return (
    <WorkDialogProvider>
      <div className="flex min-h-screen bg-canvas">
        <Nav email={email} />
        <main className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-5xl px-8 py-7">{children}</div>
        </main>
      </div>
    </WorkDialogProvider>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <AppChrome>{children}</AppChrome>
    </AuthProvider>
  );
}

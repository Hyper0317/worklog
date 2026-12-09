"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const AuthContext = createContext<string | null>(null);

export function useAuthEmail() {
  const email = useContext(AuthContext);
  if (!email) throw new Error("AuthProvider missing");
  return email;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const nextEmail = data.session?.user.email ?? null;
      setEmail(nextEmail);
      setReady(true);
      if (!nextEmail) router.replace("/login");
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const nextEmail = session?.user.email ?? null;
      setEmail(nextEmail);
      setReady(true);
      if (!nextEmail) router.replace("/login");
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [router]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-ink-light">
        正在验证登录状态…
      </div>
    );
  }

  if (!email) return null;
  return <AuthContext.Provider value={email}>{children}</AuthContext.Provider>;
}

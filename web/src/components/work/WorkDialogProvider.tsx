"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import WorkDialog, { type SavedInfo } from "./WorkDialog";
import { pruneExpiredDrafts } from "@/lib/drafts/db";

type DialogMode = { kind: "new" } | { kind: "edit"; id: string };

const WorkDialogContext = createContext<{
  openNew: () => void;
  openEdit: (id: string) => void;
} | null>(null);

export function useWorkDialog() {
  const ctx = useContext(WorkDialogContext);
  if (!ctx) throw new Error("WorkDialogProvider missing");
  return ctx;
}

function isTypingTarget(t: EventTarget | null) {
  if (!(t instanceof HTMLElement)) return false;
  return (
    t.tagName === "INPUT" ||
    t.tagName === "TEXTAREA" ||
    t.tagName === "SELECT" ||
    t.isContentEditable
  );
}

export function WorkDialogProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<DialogMode>({ kind: "new" });
  const [toast, setToast] = useState<string | null>(null);
  const saveRef = useRef<(continueCreating: boolean) => void>(() => {});
  const closeRef = useRef<() => void>(() => {});
  const router = useRouter();
  const pathname = usePathname();

  const openNew = useCallback(() => {
    setMode({ kind: "new" });
    setOpen(true);
  }, []);

  const openEdit = useCallback((id: string) => {
    setMode({ kind: "edit", id });
    setOpen(true);
  }, []);

  useEffect(() => {
    void pruneExpiredDrafts();
    const onEvent = () => {
      if (pathname !== "/meetings") openNew();
    };
    window.addEventListener("wl:new-work", onEvent);

    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (open) saveRef.current(e.shiftKey);
        return;
      }
      if (e.key === "Escape" && open) {
        // Esc 即使焦点在输入框也应能关闭弹窗（关闭有脏数据确认）
        closeRef.current();
        return;
      }
      if (isTypingTarget(e.target)) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        openNew();
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        router.push("/meetings");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("wl:new-work", onEvent);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, openNew, router, pathname]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <WorkDialogContext.Provider value={{ openNew, openEdit }}>
      {children}
      <WorkDialog
        open={open}
        mode={mode}
        onClose={() => setOpen(false)}
        onSaved={(info: SavedInfo) => {
          setToast(`已保存 ${info.display_id} · ${info.project_name}`);
          window.dispatchEvent(new Event("wl:data-changed"));
        }}
        registerSaveHandler={(fn) => {
          saveRef.current = fn;
        }}
        registerCloseHandler={(fn) => {
          closeRef.current = fn;
        }}
      />
      {toast && (
        <div className="pointer-events-none fixed left-1/2 top-[18vh] z-[100] max-w-[90vw] truncate rounded-full bg-black/75 px-6 py-3 text-sm font-medium text-white shadow-float animate-toast-in">
          {toast}
        </div>
      )}
    </WorkDialogContext.Provider>
  );
}

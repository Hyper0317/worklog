"use client";

import { useEffect } from "react";
import { withBasePath } from "@/lib/basePath";

export default function ServiceWorkerRegister() {
  useEffect(() => {
    // 仅生产环境注册，避免开发/E2E 中 SW 缓存导致版本错配与上下文串扰
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    const onLoad = () => {
      navigator.serviceWorker.register(withBasePath("/sw.js")).catch(() => {
        /* 注册失败不影响使用 */
      });
    };
    window.addEventListener("load", onLoad);
    return () => window.removeEventListener("load", onLoad);
  }, []);

  return null;
}

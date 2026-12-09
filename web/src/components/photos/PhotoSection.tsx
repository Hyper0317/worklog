"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { compressImage } from "@/lib/photos/compress";
import { Icon } from "@/components/Icon";

type PhotoRow = {
  id: string;
  storage_path: string;
  size_bytes: number;
  caption: string | null;
};

export default function PhotoSection({ recordId }: { recordId: string }) {
  const supabase = createClient();
  const [photos, setPhotos] = useState<(PhotoRow & { url: string })[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: rows } = await supabase
      .from("wl_photos")
      .select("id,storage_path,size_bytes,caption")
      .eq("work_record_id", recordId)
      .order("created_at");
    const withUrls = await Promise.all(
      (rows ?? []).map(async (p) => {
        const { data } = await supabase.storage
          .from("wl-photos")
          .createSignedUrl(p.storage_path, 600);
        return { ...p, url: data?.signedUrl ?? "" };
      }),
    );
    setPhotos(withUrls);
  }, [supabase, recordId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("仅支持图片文件");
      return;
    }
    if (photos.length >= 3) {
      setError("每条记录最多 3 张照片");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) throw new Error("登录已失效");

      const c = await compressImage(file);
      const photoId = crypto.randomUUID();
      const path = `${uid}/work-records/${recordId}/${photoId}.webp`;

      const up = await supabase.storage
        .from("wl-photos")
        .upload(path, c.blob, { contentType: "image/webp", upsert: false });
      if (up.error) throw up.error;

      const ins = await supabase.from("wl_photos").insert({
        id: photoId,
        work_record_id: recordId,
        storage_path: path,
        size_bytes: c.size,
      });
      if (ins.error) {
        await supabase.storage.from("wl-photos").remove([path]);
        throw ins.error;
      }
      setNotice(
        c.overTarget
          ? `已上传，但 ${Math.round(c.size / 1024)}KB 超过 300KB 目标`
          : "照片已上传",
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "上传失败");
    } finally {
      setBusy(false);
    }
  }

  async function remove(path: string, id: string) {
    if (!window.confirm("删除这张照片？")) return;
    await supabase.storage.from("wl-photos").remove([path]);
    await supabase.from("wl_photos").delete().eq("id", id);
    await load();
  }

  return (
    <div className="pt-2">
      <div className="text-xs font-semibold text-ink-secondary">现场照片（最多 3 张，自动压缩 WebP）</div>
      <div className="mt-2 flex flex-wrap gap-2.5">
        {photos.map((p) => (
          <div key={p.id} className="group relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.url} alt={p.caption ?? "工作照片"} className="h-20 w-20 rounded-panel border border-line object-cover" />
            <button
              onClick={() => remove(p.storage_path, p.id)}
              className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-danger text-white shadow-soft"
              aria-label="删除照片"
            >
              <Icon name="close" size={11} />
            </button>
          </div>
        ))}
        {photos.length < 3 && (
          <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-panel border-2 border-dashed border-line text-ink-light transition-colors hover:border-brand hover:bg-brand-50">
            <Icon name="image" size={20} />
            <span className="text-[11px]">{busy ? "处理中…" : "照片"}</span>
            <input type="file" accept="image/*" className="hidden" onChange={onPick} disabled={busy} />
          </label>
        )}
      </div>
      {notice && <p className="mt-1.5 text-xs text-success">{notice}</p>}
      {error && <p className="mt-1 text-xs text-danger">{translate(error)}</p>}
    </div>
  );
}

function translate(msg: string): string {
  if (msg.includes("PHOTO_LIMIT_EXCEEDED")) return "每条记录最多 3 张照片";
  if (msg.includes("WORK_RECORD_NOT_OWNED")) return "记录不存在或已删除";
  return msg;
}

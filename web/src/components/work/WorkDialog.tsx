"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createClient } from "@/lib/supabase/client";
import { useWorkstreams } from "@/lib/db/useWorkstreams";
import {
  HIGHLIGHTS,
  ROLES,
  STATUSES,
  WORK_TYPES,
} from "@/lib/domain/enums";
import {
  draftDb,
  draftKeyFor,
  DRAFT_KEY_NEW,
  type WorkDraftPayload,
} from "@/lib/drafts/db";
import {
  initialFormValues,
  loadLastDefaults,
  saveLastDefaults,
  workFormSchema,
  type WorkFormValues,
} from "./form";

type DialogMode = { kind: "new" } | { kind: "edit"; id: string };

export type SavedInfo = { display_id: string; project_name: string };

export default function WorkDialog({
  open,
  mode,
  onClose,
  onSaved,
  registerSaveHandler,
  registerCloseHandler,
}: {
  open: boolean;
  mode: DialogMode;
  onClose: () => void;
  onSaved: (info: SavedInfo, continueCreating: boolean) => void;
  registerSaveHandler: (fn: (continueCreating: boolean) => void) => void;
  registerCloseHandler: (fn: () => void) => void;
}) {
  const workstreams = useWorkstreams();
  const [advanced, setAdvanced] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [draftNotice, setDraftNotice] = useState<string | null>(null);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const form = useForm<WorkFormValues>({
    resolver: zodResolver(workFormSchema),
    defaultValues: initialFormValues({}),
  });
  const { register, handleSubmit, watch, reset, formState } = form;

  const requestClose = () => {
    if (formState.isDirty && !window.confirm("有未保存内容，草稿已保留，确定关闭？")) return;
    onClose();
  };

  const draftKey = mode.kind === "new" ? DRAFT_KEY_NEW : draftKeyFor(mode.id);

  // 打开时：新建载入草稿（若有）；编辑载入记录
  useEffect(() => {
    if (!open) return;
    const supabase = createClient();
    setServerError(null);
    setAdvanced(false);
    setDraftLoaded(false);

    (async () => {
      if (mode.kind === "new") {
        const stored = await draftDb.drafts.get(DRAFT_KEY_NEW);
        if (stored) {
          reset({ ...initialFormValues({}), ...stored.payload });
          setDraftNotice(
            `检测到未保存草稿（${new Date(stored.updatedAt).toLocaleString("zh-CN")}）`,
          );
        } else {
          reset(initialFormValues(loadLastDefaults()));
        }
      } else {
        const { data } = await supabase
          .from("wl_work_records")
          .select("*")
          .eq("id", mode.id)
          .single();
        if (data) {
          reset({
            workstream_id: data.workstream_id,
            project_name: data.project_name,
            action_text: data.action_text,
            result_text: data.result_text,
            next_step: data.next_step ?? "",
            work_date: data.work_date,
            work_type: data.work_type,
            my_role: data.my_role,
            status: data.status,
            highlight_level: data.highlight_level,
            impact_text: data.impact_text ?? "",
            evidence_url: data.evidence_url ?? "",          });
        }
      }
      setDraftLoaded(true);
    })();
  }, [open, mode, reset]);

  // 防抖写草稿
  useEffect(() => {
    if (!open || !draftLoaded) return;
    const sub = watch((values) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        const v = values as WorkFormValues;
        const payload: WorkDraftPayload = {
          workstream_id: v.workstream_id ?? "",
          project_name: v.project_name ?? "",
          action_text: v.action_text ?? "",
          result_text: v.result_text ?? "",
          next_step: v.next_step ?? "",
          work_date: v.work_date ?? "",
          work_type: v.work_type ?? "体系建设",
          my_role: v.my_role ?? "主责",
          status: v.status ?? "推进中",
          highlight_level: v.highlight_level ?? "一般",
          impact_text: v.impact_text ?? "",
          evidence_url: v.evidence_url ?? "",
        };
        void draftDb.drafts.put({ key: draftKey, payload, updatedAt: Date.now() });
      }, 800);
    });
    return () => sub.unsubscribe();
  }, [open, draftLoaded, watch, draftKey]);

  const submit = useMemo(
    () => async (continueCreating: boolean) => {
      return handleSubmit(async (v) => {
        setSubmitting(true);
        setServerError(null);
        const supabase = createClient();
        try {
          if (mode.kind === "new") {
            const { data, error } = await supabase.rpc(
              "fn_wl_create_work_record",
              {
                p_workstream_id: v.workstream_id,
                p_project_name: v.project_name,
                p_work_type: v.work_type,
                p_my_role: v.my_role,
                p_action_text: v.action_text,
                p_result_text: v.result_text,
                p_work_date: v.work_date,
                p_status: v.status,
                p_highlight_level: v.highlight_level,
                p_next_step: v.next_step || undefined,
                p_impact_text: v.impact_text || undefined,
                p_evidence_url: v.evidence_url || undefined,
              },
            );
            if (error) throw error;
            const saved = data as unknown as SavedInfo;
            saveLastDefaults({
              workstream_id: v.workstream_id,
              project_name: v.project_name,
              work_type: v.work_type,
              my_role: v.my_role,
            });
            await draftDb.drafts.delete(DRAFT_KEY_NEW);
            onSaved(saved, continueCreating);
            if (continueCreating) {
              reset(initialFormValues(loadLastDefaults()));
              setDraftNotice(null);
            } else {
              onClose();
            }
          } else {
            const { error } = await supabase
              .from("wl_work_records")
              .update({
                workstream_id: v.workstream_id,
                project_name: v.project_name,
                work_type: v.work_type,
                my_role: v.my_role,
                action_text: v.action_text,
                result_text: v.result_text,
                work_date: v.work_date,
                status: v.status,
                highlight_level: v.highlight_level,
                next_step: v.next_step || null,
                impact_text: v.impact_text || null,
                evidence_url: v.evidence_url || null,
              })
              .eq("id", mode.id);
            if (error) throw error;
            await draftDb.drafts.delete(draftKeyFor(mode.id));
            onSaved(
              { display_id: "(已更新)", project_name: v.project_name },
              false,
            );
            onClose();
          }
        } catch (e) {
          setServerError(e instanceof Error ? e.message : "保存失败");
        } finally {
          setSubmitting(false);
        }
      })();
    },
    [handleSubmit, mode, onClose, onSaved, reset],
  );

  useEffect(() => {
    registerSaveHandler(submit);
  }, [registerSaveHandler, submit]);

  useEffect(() => {
    registerCloseHandler(requestClose);
  }, [registerCloseHandler, formState.isDirty]);

  if (!open) return null;

  const inputCls =
    "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500";

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/30 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-y-auto rounded-xl bg-white p-6 shadow-xl max-lg:rounded-none max-lg:max-h-full">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">
            {mode.kind === "new" ? "新建工作" : "编辑工作"}
          </h2>
          <span className="font-mono text-xs text-slate-400">
            {mode.kind === "new" ? "保存后自动生成编号" : ""}
          </span>
        </div>

        {draftNotice && (
          <div className="mb-3 flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <span>{draftNotice}，已载入</span>
            <button
              type="button"
              className="underline"
              onClick={async () => {
                await draftDb.drafts.delete(draftKey);
                reset(initialFormValues(loadLastDefaults()));
                setDraftNotice(null);
              }}
            >
              丢弃草稿
            </button>
          </div>
        )}

        <div className="space-y-3">
          <label className="block text-sm">
            <span className="text-slate-600">工作主线</span>
            <select className={`${inputCls} mt-1`} {...register("workstream_id")}>
              <option value="">请选择</option>
              {workstreams.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} · {w.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">项目/事项 *</span>
            <input className={`${inputCls} mt-1`} {...register("project_name")} autoFocus />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">做了什么 *</span>
            <textarea rows={2} className={`${inputCls} mt-1`} {...register("action_text")} />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">当前结果 *</span>
            <textarea rows={2} className={`${inputCls} mt-1`} {...register("result_text")} />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">下一步（选填）</span>
            <input className={`${inputCls} mt-1`} {...register("next_step")} />
          </label>

          <button
            type="button"
            className="text-xs text-slate-500 underline"
            onClick={() => setAdvanced((v) => !v)}
          >
            {advanced ? "收起高级字段" : "展开高级字段（状态/影响/证据/日期/亮点）"}
          </button>

          {advanced && (
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-sm">
              <label className="block">
                <span className="text-slate-600">日期</span>
                <input type="date" className={`${inputCls} mt-1`} {...register("work_date")} />
              </label>
              <label className="block">
                <span className="text-slate-600">状态</span>
                <select className={`${inputCls} mt-1`} {...register("status")}>
                  {STATUSES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-slate-600">工作类型</span>
                <select className={`${inputCls} mt-1`} {...register("work_type")}>
                  {WORK_TYPES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-slate-600">我的角色</span>
                <select className={`${inputCls} mt-1`} {...register("my_role")}>
                  {ROLES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-slate-600">亮点层级</span>
                <select className={`${inputCls} mt-1`} {...register("highlight_level")}>
                  {HIGHLIGHTS.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
              <label className="col-span-2 block">
                <span className="text-slate-600">业务影响</span>
                <textarea rows={2} className={`${inputCls} mt-1`} {...register("impact_text")} />
              </label>
              <label className="col-span-2 block">
                <span className="text-slate-600">证据链接</span>
                <input
                  type="url"
                  className={`${inputCls} mt-1`}
                  placeholder="https://"
                  {...register("evidence_url")}
                />
              </label>
              <p className="col-span-2 text-xs text-slate-400">
                编号日期反映创建日，修改日期不会重新生成编号。照片需在记录保存后添加。
              </p>
            </div>
          )}
        </div>

        {serverError && <p className="mt-3 text-sm text-red-600">{serverError}</p>}

        <div className="mt-5 flex items-center justify-between">
          <button
            type="button"
            className="text-sm text-slate-500"
            onClick={requestClose}
          >
            取消（草稿保留）
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submit(true)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
            >
              保存并继续
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submit(false)}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50"
            >
              {submitting ? "保存中…" : "保存"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

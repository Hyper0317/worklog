"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createClient } from "@/lib/supabase/client";
import { CategoryCascader } from "@/components/CategoryCascader";
import { DateWheelPicker } from "@/components/DateWheelPicker";
import { Select } from "@/components/Select";
import { useCategories } from "@/lib/db/useCategories";
import { Icon } from "@/components/Icon";
import {
  HIGHLIGHTS,
  ROLES,
  STATUSES,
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
  WORK_TYPE_DEFAULT,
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
  const { tree, byId } = useCategories();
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
  const { register, handleSubmit, watch, reset, setValue, formState } = form;
  const { errors } = formState;
  const categoryId = watch("category_id");

  const l1ForCategory = useMemo(() => {
    const node = byId.get(categoryId);
    return node?.parent_id ?? "";
  }, [byId, categoryId]);

  const requestClose = () => {
    if (formState.isDirty && !window.confirm("有未保存内容，草稿已保留，确定关闭？")) return;
    onClose();
  };

  const draftKey = mode.kind === "new" ? DRAFT_KEY_NEW : draftKeyFor(mode.id);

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
          // 兼容旧草稿：只取当前 schema 认识的字段
          const { work_type: _wt, ...oldPayload } = stored.payload as Record<string, unknown>;
          void _wt;
          reset({ ...initialFormValues({}), ...(oldPayload as Partial<WorkFormValues>) });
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
            category_id: data.category_id,
            project_name: data.project_name,
            status: data.status,
            highlight_level: data.highlight_level,
            action_text: data.action_text,
            result_text: data.result_text,
            next_step: data.next_step ?? "",
            work_date: data.work_date,
            my_role: data.my_role,
            impact_text: data.impact_text ?? "",
            evidence_url: data.evidence_url ?? "",
          });
        }
      }
      setDraftLoaded(true);
    })();
  }, [open, mode, reset]);

  useEffect(() => {
    if (!open || !draftLoaded) return;
    const sub = watch((values) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        const v = values as WorkFormValues;
        const payload: WorkDraftPayload = {
          category_l1: l1ForCategory,
          category_l2: v.category_id ?? "",
          project_name: v.project_name ?? "",
          action_text: v.action_text ?? "",
          result_text: v.result_text ?? "",
          next_step: v.next_step ?? "",
          work_date: v.work_date ?? "",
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
  }, [open, draftLoaded, watch, draftKey, l1ForCategory]);

  const submit = useMemo(
    () => async (continueCreating: boolean) => {
      return handleSubmit(async (v) => {
        setSubmitting(true);
        setServerError(null);
        const supabase = createClient();
        try {
          if (mode.kind === "new") {
            const { data, error } = await supabase.rpc("fn_wl_create_work_record", {
              p_workstream_id: v.category_id,
              p_project_name: v.project_name,
              p_work_type: WORK_TYPE_DEFAULT,
              p_my_role: v.my_role,
              p_action_text: v.action_text,
              p_result_text: v.result_text,
              p_work_date: v.work_date,
              p_status: v.status,
              p_highlight_level: v.highlight_level,
              p_next_step: v.next_step || undefined,
              p_impact_text: v.impact_text || undefined,
              p_evidence_url: v.evidence_url || undefined,
            });
            if (error) throw error;
            const saved = data as unknown as SavedInfo;
            saveLastDefaults({
              category_l1: l1ForCategory,
              category_l2: v.category_id,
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
                category_id: v.category_id,
                project_name: v.project_name,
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
            onSaved({ display_id: "(已更新)", project_name: v.project_name }, false);
            onClose();
          }
        } catch (e) {
          setServerError(e instanceof Error ? e.message : "保存失败");
        } finally {
          setSubmitting(false);
        }
      })();
    },
    [handleSubmit, mode, onClose, onSaved, reset, l1ForCategory],
  );

  useEffect(() => {
    registerSaveHandler(submit);
  }, [registerSaveHandler, submit]);
  useEffect(() => {
    registerCloseHandler(requestClose);
  }, [registerCloseHandler, formState.isDirty]);

  if (!open) return null;

  const inputCls = "wl-input py-2.5";

  return (
    <div
      className="wl-overlay fixed inset-0"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="wl-modal flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-6 pb-4 pt-5">
          <h2 className="text-[17px] font-bold tracking-[-0.3px]">
            {mode.kind === "new" ? "新建工作" : "编辑工作"}
          </h2>
          <button
            type="button"
            onClick={requestClose}
            aria-label="关闭"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-black/5 text-ink-secondary transition-colors hover:bg-black/10"
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        <div className="wl-scroll flex-1 overflow-y-auto px-6 py-5">
        {draftNotice && (
          <div className="mb-3 flex items-center justify-between rounded-panel bg-warning-soft px-3 py-2 text-xs text-warning-dark">
            <span>{draftNotice}，已载入</span>
            <button
              type="button"
              className="font-semibold underline"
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

        <div className="space-y-4">
          <div>
            <span className="wl-label">分类 *</span>
            <CategoryCascader
              l1={l1ForCategory}
              l2={categoryId}
              allowCreate
              onChange={(l1Id, l2Id) => {
                setValue("category_id", l2Id, { shouldValidate: true, shouldDirty: true });
                void l1Id;
              }}
            />
          </div>
          <label className="block">
            <span className="wl-label">
              项目/事项 <span className="text-danger">*</span>
            </span>
            <input className={inputCls} {...register("project_name")} autoFocus />
            {errors.project_name && <FieldError msg={errors.project_name.message} />}
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="wl-label">
                日期 <span className="text-danger">*</span>
              </span>
              <DateWheelPicker
                value={watch("work_date") ?? ""}
                error={errors.work_date?.message}
                onChange={(v) => setValue("work_date", v, { shouldValidate: true, shouldDirty: true })}
              />
            </label>
            <div className="block">
              <span className="wl-label">状态</span>
              <Select
                value={watch("status") ?? "推进中"}
                options={STATUSES.map((s) => ({ value: s, label: s }))}
                onChange={(v) => setValue("status", v, { shouldDirty: true })}
              />
            </div>
          </div>
          <label className="block">
            <span className="wl-label">
              做了什么 <span className="text-danger">*</span>
            </span>
            <textarea rows={2} className={inputCls} {...register("action_text")} />
            {errors.action_text && <FieldError msg={errors.action_text.message} />}
          </label>
          <label className="block">
            <span className="wl-label">
              当前结果 <span className="text-danger">*</span>
            </span>
            <textarea rows={2} className={inputCls} {...register("result_text")} />
            {errors.result_text && <FieldError msg={errors.result_text.message} />}
          </label>
          <label className="block">
            <span className="wl-label">下一步（选填）</span>
            <input className={inputCls} {...register("next_step")} />
          </label>
          {!categoryId && (
            <p className="text-xs text-danger">请选择到二级分类</p>
          )}

          <button
            type="button"
            className="text-xs font-medium text-brand hover:underline"
            onClick={() => setAdvanced((v) => !v)}
          >
            {advanced ? "收起高级字段" : "展开高级字段（亮点/角色/影响/证据）"}
          </button>

          {advanced && (
            <div className="grid grid-cols-2 gap-3 rounded-panel bg-canvas p-4">
              <div className="block">
                <span className="wl-label">亮点层级</span>
                <Select
                  value={watch("highlight_level") ?? "一般"}
                  options={HIGHLIGHTS.map((s) => ({ value: s, label: s }))}
                  onChange={(v) => setValue("highlight_level", v, { shouldDirty: true })}
                />
              </div>
              <div className="block">
                <span className="wl-label">我的角色</span>
                <Select
                  value={watch("my_role") ?? "主责"}
                  options={ROLES.map((s) => ({ value: s, label: s }))}
                  onChange={(v) => setValue("my_role", v, { shouldDirty: true })}
                />
              </div>
              <label className="col-span-2 block">
                <span className="wl-label">业务影响</span>
                <textarea rows={2} className={inputCls} {...register("impact_text")} />
              </label>
              <label className="col-span-2 block">
                <span className="wl-label">证据链接</span>
                <input type="url" placeholder="https://" className={inputCls} {...register("evidence_url")} />
              </label>
              <p className="col-span-2 text-xs text-ink-light">
                编号日期反映创建日，修改日期不会重新生成编号。照片需在记录保存后添加。
              </p>
            </div>
          )}
        </div>

        {serverError && <p className="mt-3 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{serverError}</p>}
        </div>

        <div className="flex items-center justify-between border-t border-line bg-card px-6 py-4">
          <button type="button" className="wl-btn-ghost" onClick={requestClose}>
            取消（草稿保留）
          </button>
          <div className="flex gap-2">
            <button type="button" disabled={submitting} onClick={() => void submit(true)} className="wl-btn-outline wl-btn-sm">
              保存并继续
            </button>
            <button type="button" disabled={submitting} onClick={() => void submit(false)} className="wl-btn-primary wl-btn-sm">
              {submitting ? "保存中…" : "保存"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function FieldError({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <p className="mt-1 text-xs text-danger">{msg}</p>;
}

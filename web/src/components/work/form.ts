"use client";

import { z } from "zod";
import { HIGHLIGHTS, ROLES, STATUSES } from "@/lib/domain/enums";
import { todayBeijing } from "@/lib/domain/dates";

// 工作类型已从录入表单移除（与二级分类重叠），提交时统一写"其他"。
export const WORK_TYPE_DEFAULT = "其他";

export const workFormSchema = z.object({
  category_id: z.string().uuid("请选择二级分类"),
  project_name: z.string().trim().min(1, "请填写项目/事项"),
  status: z.enum(STATUSES as [string, ...string[]]),
  highlight_level: z.enum(HIGHLIGHTS as [string, ...string[]]),
  action_text: z.string().trim().min(1, "请填写做了什么"),
  result_text: z.string().trim().min(1, "请填写当前结果"),
  next_step: z.string().trim().optional().default(""),
  work_date: z.string().min(1, "请选择日期"),
  my_role: z.enum(ROLES as [string, ...string[]]),
  impact_text: z.string().trim().optional().default(""),
  evidence_url: z.string().trim().optional().default(""),
});

export type WorkFormValues = z.infer<typeof workFormSchema>;

const DEFAULTS_KEY = "wl:lastDefaults";

export type LastDefaults = {
  category_l1: string;
  category_l2: string;
};

export function loadLastDefaults(): Partial<LastDefaults> {
  try {
    return JSON.parse(localStorage.getItem(DEFAULTS_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export function saveLastDefaults(v: LastDefaults) {
  localStorage.setItem(DEFAULTS_KEY, JSON.stringify(v));
}

export function initialFormValues(last: Partial<LastDefaults>): WorkFormValues {
  return {
    category_id: last.category_l2 ?? "",
    project_name: "",
    status: "推进中",
    highlight_level: "一般",
    action_text: "",
    result_text: "",
    next_step: "",
    work_date: todayBeijing(),
    my_role: "主责",
    impact_text: "",
    evidence_url: "",
  };
}

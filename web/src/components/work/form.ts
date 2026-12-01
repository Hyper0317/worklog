"use client";

import { z } from "zod";
import {
  HIGHLIGHTS,
  ROLES,
  STATUSES,
  WORK_TYPES,
} from "@/lib/domain/enums";
import { todayBeijing } from "@/lib/domain/dates";

export const workFormSchema = z.object({
  workstream_id: z.string().uuid(),
  project_name: z.string().trim().min(1, "请填写项目/事项"),
  action_text: z.string().trim().min(1, "请填写做了什么"),
  result_text: z.string().trim().min(1, "请填写当前结果"),
  next_step: z.string().trim().optional().default(""),
  work_date: z.string().min(1),
  work_type: z.enum(WORK_TYPES as [string, ...string[]]),
  my_role: z.enum(ROLES as [string, ...string[]]),
  status: z.enum(STATUSES as [string, ...string[]]),
  highlight_level: z.enum(HIGHLIGHTS as [string, ...string[]]),
  impact_text: z.string().trim().optional().default(""),
  evidence_url: z.string().trim().optional().default(""),
});

export type WorkFormValues = z.infer<typeof workFormSchema>;

const DEFAULTS_KEY = "wl:lastDefaults";

export type LastDefaults = {
  workstream_id: string;
  project_name: string;
  work_type: string;
  my_role: string;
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
    workstream_id: last.workstream_id ?? "",
    project_name: last.project_name ?? "",
    action_text: "",
    result_text: "",
    next_step: "",
    work_date: todayBeijing(),
    work_type: last.work_type ?? "体系建设",
    my_role: last.my_role ?? "主责",
    status: "推进中",
    highlight_level: "一般",
    impact_text: "",
    evidence_url: "",
  };
}

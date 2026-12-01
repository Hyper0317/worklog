import { z } from "zod";

// 与数据库 CHECK 约束一致；契约漂移由 contract 测试兜底
export const zStatus = z.enum([
  "未开始",
  "推进中",
  "待审核",
  "已完成",
  "暂停",
  "取消",
]);
export const zWorkType = z.enum([
  "认证",
  "质量文化",
  "培训",
  "体系建设",
  "流程改善",
  "交付管理",
  "项目支持",
  "其他",
]);
export const zRole = z.enum(["主责", "协办", "支持", "临时补位"]);
export const zHighlight = z.enum(["一般", "重点", "核心成果"]);
export const zDepartment = z.enum(["体系管理", "POP", "跨部门"]);

export const STATUSES = zStatus.options;
export const WORK_TYPES = zWorkType.options;
export const ROLES = zRole.options;
export const HIGHLIGHTS = zHighlight.options;
export const DEPARTMENTS = zDepartment.options;

// seed 固定 UUID（0001_workstreams.sql）
export const WORKSTREAM_IDS = {
  "1.1": "00000000-0000-0000-0000-000000000101",
  "2.1": "00000000-0000-0000-0000-000000000201",
  "2.3": "00000000-0000-0000-0000-000000000203",
  "2.4": "00000000-0000-0000-0000-000000000204",
  "3.2": "00000000-0000-0000-0000-000000000302",
  POP: "00000000-0000-0000-0000-000000000070",
  OTHER: "00000000-0000-0000-0000-000000000099",
} as const;

export type WorkstreamCode = keyof typeof WORKSTREAM_IDS;

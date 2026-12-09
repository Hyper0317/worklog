// WorkLog 数据库类型（对应迁移 0003；Supabase 生成类型的精简版，
// 仅覆盖应用实际使用的表与 RPC。结构变更后可在有 Management Token 时用
// scripts/gen-types.sh 重新拉取完整生成版替换本文件。）

export type Json = string | number | boolean | null | { [key: string]: Json } | Json[];

export interface Database {
  public: {
    Tables: {
      wl_categories: {
        Row: {
          id: string;
          owner_id: string;
          parent_id: string | null;
          name: string;
          code: string | null;
          sort_order: number;
          active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          parent_id?: string | null;
          name: string;
          code?: string | null;
          sort_order?: number;
          active?: boolean;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["wl_categories"]["Insert"]>;
        Relationships: [];
      };
      wl_work_records: {
        Row: {
          id: string;
          owner_id: string;
          display_id: string;
          work_date: string;
          category_id: string;
          project_name: string;
          work_type: string;
          my_role: string;
          status: string;
          highlight_level: string;
          action_text: string;
          result_text: string;
          impact_text: string | null;
          next_step: string | null;
          evidence_url: string | null;
          created_at: string;
          updated_at: string;
          archived_at: string | null;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          display_id?: string;
          work_date?: string;
          category_id: string;
          project_name: string;
          work_type: string;
          my_role: string;
          status?: string;
          highlight_level?: string;
          action_text: string;
          result_text: string;
          impact_text?: string | null;
          next_step?: string | null;
          evidence_url?: string | null;
          created_at?: string;
          updated_at?: string;
          archived_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["wl_work_records"]["Insert"]>;
        Relationships: [];
      };
      wl_meetings: {
        Row: {
          id: string;
          owner_id: string;
          meeting_date: string;
          meeting_name: string;
          category_id: string;
          duration_minutes: number;
          import_batch_id: string | null;
          created_at: string;
          updated_at: string;
          archived_at: string | null;
        };
        Insert: Database["public"]["Tables"]["wl_meetings"]["Row"];
        Update: Partial<Database["public"]["Tables"]["wl_meetings"]["Row"]>;
        Relationships: [];
      };
      wl_meeting_imports: {
        Row: {
          id: string;
          owner_id: string;
          target_month: string;
          mode: string;
          source_type: string;
          source_name: string;
          total_rows: number;
          inserted_rows: number;
          skipped_duplicates: number;
          status: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["wl_meeting_imports"]["Row"]>;
        Update: Partial<Database["public"]["Tables"]["wl_meeting_imports"]["Row"]>;
        Relationships: [];
      };
      wl_photos: {
        Row: {
          id: string;
          owner_id: string;
          work_record_id: string;
          storage_path: string;
          size_bytes: number;
          caption: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["wl_photos"]["Row"]>;
        Update: Partial<Database["public"]["Tables"]["wl_photos"]["Row"]>;
        Relationships: [];
      };
      wl_record_seq: {
        Row: { owner_id: string; seq_date: string; last_no: number };
        Insert: { owner_id: string; seq_date: string; last_no?: number };
        Update: { last_no?: number };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      fn_wl_create_work_record: {
        Args: {
          p_workstream_id: string;
          p_project_name: string;
          p_work_type: string;
          p_my_role: string;
          p_action_text: string;
          p_result_text: string;
          p_work_date?: string | null;
          p_status?: string;
          p_highlight_level?: string;
          p_next_step?: string | null;
          p_impact_text?: string | null;
          p_evidence_url?: string | null;
        };
        Returns: Database["public"]["Tables"]["wl_work_records"]["Row"];
      };
      fn_wl_archive_work_record: { Args: { p_id: string }; Returns: undefined };
      fn_wl_import_meetings: {
        Args: {
          p_target_month: string;
          p_mode: string;
          p_source_type: string;
          p_source_name: string;
          p_rows: Json;
        };
        Returns: Json;
      };
      fn_wl_revoke_meeting_import: { Args: { p_batch_id: string }; Returns: undefined };
      fn_wl_get_stats: { Args: { p_from: string; p_to: string }; Returns: Json };
      fn_seed_default_categories: { Args: Record<string, never>; Returns: undefined };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

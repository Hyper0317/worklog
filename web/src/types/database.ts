export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      wl_meeting_imports: {
        Row: {
          created_at: string
          id: string
          inserted_rows: number
          mode: string
          owner_id: string
          skipped_duplicates: number
          source_name: string
          source_type: string
          status: string
          target_month: string
          total_rows: number
        }
        Insert: {
          created_at?: string
          id?: string
          inserted_rows: number
          mode: string
          owner_id?: string
          skipped_duplicates?: number
          source_name: string
          source_type: string
          status?: string
          target_month: string
          total_rows: number
        }
        Update: {
          created_at?: string
          id?: string
          inserted_rows?: number
          mode?: string
          owner_id?: string
          skipped_duplicates?: number
          source_name?: string
          source_type?: string
          status?: string
          target_month?: string
          total_rows?: number
        }
        Relationships: []
      }
      wl_meetings: {
        Row: {
          archived_at: string | null
          created_at: string
          department: string
          duration_minutes: number
          id: string
          import_batch_id: string
          meeting_date: string
          meeting_name: string
          owner_id: string
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          department: string
          duration_minutes: number
          id?: string
          import_batch_id: string
          meeting_date: string
          meeting_name: string
          owner_id?: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          department?: string
          duration_minutes?: number
          id?: string
          import_batch_id?: string
          meeting_date?: string
          meeting_name?: string
          owner_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wl_meetings_import_batch_id_fkey"
            columns: ["import_batch_id"]
            isOneToOne: false
            referencedRelation: "wl_meeting_imports"
            referencedColumns: ["id"]
          },
        ]
      }
      wl_photos: {
        Row: {
          caption: string | null
          created_at: string
          id: string
          owner_id: string
          size_bytes: number
          storage_path: string
          work_record_id: string
        }
        Insert: {
          caption?: string | null
          created_at?: string
          id?: string
          owner_id?: string
          size_bytes: number
          storage_path: string
          work_record_id: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          id?: string
          owner_id?: string
          size_bytes?: number
          storage_path?: string
          work_record_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wl_photos_work_record_id_fkey"
            columns: ["work_record_id"]
            isOneToOne: false
            referencedRelation: "v_wl_work_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wl_photos_work_record_id_fkey"
            columns: ["work_record_id"]
            isOneToOne: false
            referencedRelation: "wl_work_records"
            referencedColumns: ["id"]
          },
        ]
      }
      wl_record_seq: {
        Row: {
          last_no: number
          owner_id: string
          seq_date: string
        }
        Insert: {
          last_no?: number
          owner_id: string
          seq_date: string
        }
        Update: {
          last_no?: number
          owner_id?: string
          seq_date?: string
        }
        Relationships: []
      }
      wl_work_records: {
        Row: {
          action_text: string
          archived_at: string | null
          created_at: string
          display_id: string
          evidence_url: string | null
          highlight_level: string
          id: string
          impact_text: string | null
          my_role: string
          next_step: string | null
          owner_id: string
          project_name: string
          result_text: string
          status: string
          updated_at: string
          work_date: string
          work_type: string
          workstream_id: string
        }
        Insert: {
          action_text: string
          archived_at?: string | null
          created_at?: string
          display_id: string
          evidence_url?: string | null
          highlight_level?: string
          id?: string
          impact_text?: string | null
          my_role: string
          next_step?: string | null
          owner_id?: string
          project_name: string
          result_text: string
          status?: string
          updated_at?: string
          work_date?: string
          work_type: string
          workstream_id: string
        }
        Update: {
          action_text?: string
          archived_at?: string | null
          created_at?: string
          display_id?: string
          evidence_url?: string | null
          highlight_level?: string
          id?: string
          impact_text?: string | null
          my_role?: string
          next_step?: string | null
          owner_id?: string
          project_name?: string
          result_text?: string
          status?: string
          updated_at?: string
          work_date?: string
          work_type?: string
          workstream_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wl_work_records_workstream_id_fkey"
            columns: ["workstream_id"]
            isOneToOne: false
            referencedRelation: "wl_workstreams"
            referencedColumns: ["id"]
          },
        ]
      }
      wl_workstreams: {
        Row: {
          active: boolean
          code: string
          department: string
          id: string
          id_code: string
          name: string
          sort_order: number
        }
        Insert: {
          active?: boolean
          code: string
          department: string
          id?: string
          id_code: string
          name: string
          sort_order?: number
        }
        Update: {
          active?: boolean
          code?: string
          department?: string
          id?: string
          id_code?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
    }
    Views: {
      v_wl_meetings: {
        Row: {
          archived_at: string | null
          created_at: string | null
          department: string | null
          duration_minutes: number | null
          id: string | null
          import_batch_id: string | null
          meeting_date: string | null
          meeting_name: string | null
          month_no: number | null
          owner_id: string | null
          quarter_no: number | null
          updated_at: string | null
          year_no: number | null
        }
        Insert: {
          archived_at?: string | null
          created_at?: string | null
          department?: string | null
          duration_minutes?: number | null
          id?: string | null
          import_batch_id?: string | null
          meeting_date?: string | null
          meeting_name?: string | null
          month_no?: never
          owner_id?: string | null
          quarter_no?: never
          updated_at?: string | null
          year_no?: never
        }
        Update: {
          archived_at?: string | null
          created_at?: string | null
          department?: string | null
          duration_minutes?: number | null
          id?: string | null
          import_batch_id?: string | null
          meeting_date?: string | null
          meeting_name?: string | null
          month_no?: never
          owner_id?: string | null
          quarter_no?: never
          updated_at?: string | null
          year_no?: never
        }
        Relationships: [
          {
            foreignKeyName: "wl_meetings_import_batch_id_fkey"
            columns: ["import_batch_id"]
            isOneToOne: false
            referencedRelation: "wl_meeting_imports"
            referencedColumns: ["id"]
          },
        ]
      }
      v_wl_work_records: {
        Row: {
          action_text: string | null
          archived_at: string | null
          created_at: string | null
          display_id: string | null
          evidence_url: string | null
          highlight_level: string | null
          id: string | null
          impact_text: string | null
          iso_week: number | null
          iso_year: number | null
          month_no: number | null
          my_role: string | null
          next_step: string | null
          owner_id: string | null
          project_name: string | null
          quarter_no: number | null
          result_text: string | null
          status: string | null
          updated_at: string | null
          work_date: string | null
          work_type: string | null
          workstream_id: string | null
          year_no: number | null
        }
        Insert: {
          action_text?: string | null
          archived_at?: string | null
          created_at?: string | null
          display_id?: string | null
          evidence_url?: string | null
          highlight_level?: string | null
          id?: string | null
          impact_text?: string | null
          iso_week?: never
          iso_year?: never
          month_no?: never
          my_role?: string | null
          next_step?: string | null
          owner_id?: string | null
          project_name?: string | null
          quarter_no?: never
          result_text?: string | null
          status?: string | null
          updated_at?: string | null
          work_date?: string | null
          work_type?: string | null
          workstream_id?: string | null
          year_no?: never
        }
        Update: {
          action_text?: string | null
          archived_at?: string | null
          created_at?: string | null
          display_id?: string | null
          evidence_url?: string | null
          highlight_level?: string | null
          id?: string | null
          impact_text?: string | null
          iso_week?: never
          iso_year?: never
          month_no?: never
          my_role?: string | null
          next_step?: string | null
          owner_id?: string | null
          project_name?: string | null
          quarter_no?: never
          result_text?: string | null
          status?: string | null
          updated_at?: string | null
          work_date?: string | null
          work_type?: string | null
          workstream_id?: string | null
          year_no?: never
        }
        Relationships: [
          {
            foreignKeyName: "wl_work_records_workstream_id_fkey"
            columns: ["workstream_id"]
            isOneToOne: false
            referencedRelation: "wl_workstreams"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      fn_wl_archive_work_record: { Args: { p_id: string }; Returns: undefined }
      fn_wl_create_work_record: {
        Args: {
          p_action_text: string
          p_evidence_url?: string
          p_highlight_level?: string
          p_impact_text?: string
          p_my_role: string
          p_next_step?: string
          p_project_name: string
          p_result_text: string
          p_status?: string
          p_work_date?: string
          p_work_type: string
          p_workstream_id: string
        }
        Returns: {
          action_text: string
          archived_at: string | null
          created_at: string
          display_id: string
          evidence_url: string | null
          highlight_level: string
          id: string
          impact_text: string | null
          my_role: string
          next_step: string | null
          owner_id: string
          project_name: string
          result_text: string
          status: string
          updated_at: string
          work_date: string
          work_type: string
          workstream_id: string
        }
        SetofOptions: {
          from: "*"
          to: "wl_work_records"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_wl_get_stats: { Args: { p_from: string; p_to: string }; Returns: Json }
      fn_wl_import_meetings: {
        Args: {
          p_mode: string
          p_rows: Json
          p_source_name: string
          p_source_type: string
          p_target_month: string
        }
        Returns: Json
      }
      fn_wl_revoke_meeting_import: {
        Args: { p_batch_id: string }
        Returns: undefined
      }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

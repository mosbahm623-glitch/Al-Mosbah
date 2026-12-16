// Generated from the Supabase schema (project kytaxbhajnmdstyiorus). Regenerate after every migration.

/** What a database function that returns jsonb hands back; each caller in src/lib says the real shape with .returns<T>(). */
type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

type Rel = { foreignKeyName: string; columns: string[]; isOneToOne: false; referencedRelation: string; referencedColumns: string[] }
type T<R, I, U, Rels extends Rel[] = []> = { Row: R; Insert: I; Update: U; Relationships: Rels }

export type Database = {
  public: {
    Tables: {
      change_requests: T<
        { id: string; target: string; action: string; entry_id: string | null; return_id: string | null; advance_id: string | null; old_data: Json; new_data: Json; base_rev: number | null; reason: string | null; status: string; reject_reason: string | null; created_by: string; created_at: string; decided_by: string | null; decided_at: string | null },
        { id?: never },
        { id?: never },
        [
          { foreignKeyName: 'change_requests_advance_id_fkey'; columns: ['advance_id']; isOneToOne: false; referencedRelation: 'advances'; referencedColumns: ['id'] },
          { foreignKeyName: 'change_requests_created_by_fkey'; columns: ['created_by']; isOneToOne: false; referencedRelation: 'profiles'; referencedColumns: ['id'] },
        ]
      >
      project_shares: T<
        { id: string; project_id: string; token: string; created_by: string | null; created_at: string; expires_at: string | null; revoked_at: string | null; show_seq: boolean; show_date: boolean },
        { id?: string; project_id: string; token?: string; created_by?: string | null; created_at?: string; expires_at?: string | null; revoked_at?: string | null; show_seq?: boolean; show_date?: boolean },
        { expires_at?: string | null; revoked_at?: string | null; show_seq?: boolean; show_date?: boolean }
      >
      entry_attachments: T<
        { id: string; entry_id: string; path: string; file_name: string | null; created_by: string | null; created_at: string },
        { id?: string; entry_id: string; path: string; file_name?: string | null; created_by?: string | null; created_at?: string },
        { file_name?: string | null }
      >
      notifications: T<
        { id: number; user_id: string; kind: string; title: string; body: string | null; url: string | null; created_at: string; read_at: string | null },
        { id?: never; user_id: string; kind: string; title: string; body?: string | null; url?: string | null; created_at?: string; read_at?: string | null },
        { read_at?: string | null }
      >
      contractor_contacts: T<
        { contractor_id: string; phone: string },
        { contractor_id: string; phone: string },
        { contractor_id?: string; phone?: string }
      >
      advance_contacts: T<
        { advance_id: string; phone: string },
        { advance_id: string; phone: string },
        { advance_id?: string; phone?: string }
      >
      push_subscriptions: T<
        { id: number; user_id: string; endpoint: string; p256dh: string; auth: string; created_at: string },
        { id?: never; user_id: string; endpoint: string; p256dh: string; auth: string; created_at?: string },
        { endpoint?: string; p256dh?: string; auth?: string }
      >
      backup_log: T<
        { at: string; by: string | null; id: number; note: string | null },
        { at?: string; by?: string | null; id?: never; note?: string | null },
        { at?: string; by?: string | null; id?: never; note?: string | null }
      >
      advance_installments: T<
        { advance_id: string; amount: number; bank_id: string | null; created_at: string; created_by: string | null; decided_at: string | null; decided_by: string | null; id: string; paid_on: string; pay_no: string | null; reject_reason: string | null; status: string; transfer_id: string | null },
        { advance_id: string; amount: number; bank_id?: string | null; created_at?: string; id?: string; paid_on?: string; reject_reason?: string | null; status?: string },
        { advance_id?: string; amount?: number; bank_id?: string | null; created_at?: string; id?: string; paid_on?: string; reject_reason?: string | null; status?: string }
      >
      advance_returns: T<
        { advance_id: string; amount: number; created_at: string; id: string; notes: string | null; returned_on: string; transfer_id: string | null },
        { advance_id: string; amount: number; created_at?: string; id?: string; notes?: string | null; returned_on?: string },
        { advance_id?: string; amount?: number; created_at?: string; id?: string; notes?: string | null; returned_on?: string }
      >
      advances: T<
        { created_at: string; holder_name: string; holder_phone: string | null; id: string; notes: string | null; status: string },
        { created_at?: string; holder_name: string; holder_phone?: string | null; id?: string; notes?: string | null; status?: string },
        { created_at?: string; holder_name?: string; holder_phone?: string | null; id?: string; notes?: string | null; status?: string }
      >
      bank_accounts: T<
        { created_at: string; id: string; logo: string | null; name: string; opening_balance: number },
        { created_at?: string; id?: string; logo?: string | null; name: string; opening_balance?: number },
        { created_at?: string; id?: string; logo?: string | null; name?: string; opening_balance?: number }
      >
      bank_transfers: T<
        { amount: number; created_at: string; created_by: string | null; from_bank: string; id: string; notes: string | null; to_bank: string; transfer_date: string },
        { amount: number; created_at?: string; created_by?: string | null; from_bank: string; id?: string; notes?: string | null; to_bank: string; transfer_date?: string },
        { amount?: number; created_at?: string; created_by?: string | null; from_bank?: string; id?: string; notes?: string | null; to_bank?: string; transfer_date?: string }
      >
      contractor_transactions: T<
        { amount: number; bank_id: string | null; contractor_id: string; created_at: string; id: string; kind: string; notes: string | null; project_id: string | null; txn_date: string },
        { amount: number; bank_id?: string | null; contractor_id: string; created_at?: string; id?: string; kind: string; notes?: string | null; project_id?: string | null; txn_date?: string },
        { amount?: number; bank_id?: string | null; contractor_id?: string; created_at?: string; id?: string; kind?: string; notes?: string | null; project_id?: string | null; txn_date?: string }
      >
      contractor_due_items: T<
        { amount: number; category: string | null; created_at: string; id: string; item: string; position: number; transaction_id: string },
        { amount: number; category?: string | null; created_at?: string; id?: string; item: string; position?: number; transaction_id: string },
        { amount?: number; category?: string | null; created_at?: string; id?: string; item?: string; position?: number; transaction_id?: string }
      >
      payment_distributions: T<
        { contractor_id: string; created_at: string; created_by: string | null; id: string; project_id: string },
        { contractor_id: string; created_at?: string; created_by?: string | null; id?: string; project_id: string },
        { contractor_id?: string; created_at?: string; created_by?: string | null; id?: string; project_id?: string }
      >
      payment_distribution_items: T<
        { amount: number; category: string; distribution_id: string; id: string; item: string; position: number },
        { amount: number; category: string; distribution_id: string; id?: string; item: string; position?: number },
        { amount?: number; category?: string; distribution_id?: string; id?: string; item?: string; position?: number }
      >
      payment_distribution_entries: T<
        { amount: number; distribution_id: string; entry_id: string; id: string },
        { amount: number; distribution_id: string; entry_id: string; id?: string },
        { amount?: number; distribution_id?: string; entry_id?: string; id?: string }
      >
      contractors: T<
        { created_at: string; id: string; name: string },
        { created_at?: string; id?: string; name: string },
        { created_at?: string; id?: string; name?: string }
      >
      entries: T<
        {
          advance_id: string | null; amount: number; bank_id: string | null; category: string; contractor_id: string | null
          created_at: string; created_by: string | null; decided_at: string | null; decided_by: string | null
          entry_date: string; id: string; item: string | null; kind: string; notes: string | null; entered_by_name: string | null
          project_id: string; seq: number; rev: number; status: string; deleted_at: string | null; deleted_by: string | null; status_before_delete: string | null; delete_reason: string | null; reject_reason: string | null; edit_reason: string | null
        },
        {
          advance_id?: string | null; amount: number; bank_id?: string | null; category: string; contractor_id?: string | null
          created_at?: string; created_by?: string | null; decided_at?: string | null; decided_by?: string | null
          entry_date?: string; id?: string; item?: string | null; kind: string; notes?: string | null; entered_by_name?: string | null
          project_id: string; seq?: never; rev?: never; status?: string; deleted_at?: never; deleted_by?: never; status_before_delete?: never; delete_reason?: never; reject_reason?: never; edit_reason?: never
        },
        {
          advance_id?: string | null; amount?: number; bank_id?: string | null; category?: string; contractor_id?: string | null
          created_at?: string; created_by?: string | null; decided_at?: string | null; decided_by?: string | null
          entry_date?: string; id?: string; item?: string | null; kind?: string; notes?: string | null; entered_by_name?: string | null
          project_id?: string; seq?: never; rev?: never; status?: string; deleted_at?: never; deleted_by?: never; status_before_delete?: never; delete_reason?: never; reject_reason?: string | null; edit_reason?: never
        }
      >
      expense_categories: T<
        { created_at: string; id: string; name: string },
        { created_at?: string; id?: string; name: string },
        { created_at?: string; id?: string; name?: string }
      >
      expense_items: T<
        { category_id: string; created_at: string; id: string; name: string },
        { category_id: string; created_at?: string; id?: string; name: string },
        { category_id?: string; created_at?: string; id?: string; name?: string },
        [{ foreignKeyName: 'expense_items_category_id_fkey'; columns: ['category_id']; isOneToOne: false; referencedRelation: 'expense_categories'; referencedColumns: ['id'] }]
      >
      profiles: T<
        { can_delete_entries: boolean; can_edit_approved: boolean; can_edit_entries: boolean; created_at: string; email: string | null; full_name: string | null; id: string; is_active: boolean; must_change_password: boolean; project_types: string[]; role: string; voice_enabled: boolean },
        { can_delete_entries?: boolean; can_edit_approved?: boolean; can_edit_entries?: boolean; created_at?: string; email?: string | null; full_name?: string | null; id: string; is_active?: boolean; must_change_password?: boolean; project_types?: string[]; role?: string; voice_enabled?: boolean },
        { can_delete_entries?: boolean; can_edit_approved?: boolean; can_edit_entries?: boolean; created_at?: string; email?: string | null; full_name?: string | null; id?: string; is_active?: boolean; must_change_password?: boolean; project_types?: string[]; role?: string; voice_enabled?: boolean }
      >
      projects: T<
        { budget: number; created_at: string; id: string; name: string; status: string; type: string },
        { budget?: number; created_at?: string; id?: string; name: string; status?: string; type?: string },
        { budget?: number; created_at?: string; id?: string; name?: string; status?: string; type?: string }
      >
      user_advance_access: T<
        { advance_id: string; user_id: string },
        { advance_id: string; user_id: string },
        { advance_id?: string; user_id?: string }
      >
      user_bank_access: T<
        { bank_id: string; user_id: string },
        { bank_id: string; user_id: string },
        { bank_id?: string; user_id?: string }
      >
      user_project_access: T<
        { project_id: string; user_id: string },
        { project_id: string; user_id: string },
        { project_id?: string; user_id?: string }
      >
      user_permissions: T<
        { level: string; module: string; user_id: string },
        { level: string; module: string; user_id: string },
        { level?: string; module?: string; user_id?: string }
      >
    }
    Views: { [_ in never]: never }
    Functions: {
      advance_summaries: { Args: never; Returns: Json[] }
      advance_alert_settings: { Args: never; Returns: { [key: string]: Json | undefined } }
      save_advance_alert_settings: { Args: { p_admin: boolean; p_holder: boolean; p_owner: boolean; p_rows: Json }; Returns: undefined }
      log_client_error: { Args: { p_message: string; p_stack: string; p_route: string; p_version: string }; Returns: undefined }
      bank_movements: { Args: { p_bank: string }; Returns: Json[] }
      bank_summaries: { Args: never; Returns: Json[] }
      dashboard_summary: { Args: never; Returns: { [key: string]: Json | undefined } }
      duplicate_entry_groups: { Args: never; Returns: Json[] }
      transfer_between_advances: { Args: { p_from: string; p_to: string; p_amount: number; p_date: string; p_notes: string | null }; Returns: string }
      distribute_payments: { Args: { p_project: string; p_contractor: string; p_entries: string[]; p_items: Json }; Returns: string }
      undo_payment_distribution: { Args: { p_id: string }; Returns: undefined }
      merge_contractors: { Args: { p_keep: string; p_drop: string[] }; Returns: Json }
      merge_categories: { Args: { p_keep: string; p_drop: string[] }; Returns: Json }
      cancel_advance_transfer: { Args: { p_id: string }; Returns: undefined }
      decide_change: { Args: { p_id: string; p_approve: boolean; p_reason?: string | null }; Returns: boolean }
      request_return_change: { Args: { p_action: string; p_advance: string; p_return?: string | null; p_amount?: number | null; p_date?: string | null; p_notes?: string | null }; Returns: boolean }
      delete_entry: { Args: { p_id: string; p_rev: number; p_reason: string }; Returns: boolean }
      edit_entry: { Args: { p_id: string; p_rev: number; p_reason: string; p_row: Json }; Returns: boolean }
      restore_entry: { Args: { p_id: string }; Returns: boolean }
      send_test_notification: { Args: { p_users?: string[] | null }; Returns: number }
      low_balance_overview: { Args: never; Returns: Json }
      send_low_balance_reminder: { Args: never; Returns: Json }
      push_devices: { Args: never; Returns: Json }
      password_changed: { Args: Record<string, never>; Returns: undefined }
      project_deleted_entries: { Args: { p_project: string }; Returns: Json[] }
      deleted_entries: { Args: never; Returns: Json[] }
      entry_history_of: { Args: { p_id: string }; Returns: Json[] }
      project_summaries: { Args: never; Returns: Json[] }
      shared_project: { Args: { p_token: string }; Returns: { [key: string]: Json | undefined } | null }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

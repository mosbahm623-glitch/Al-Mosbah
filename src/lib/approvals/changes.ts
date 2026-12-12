import { supabase } from '../supabase'

/** The values a request wants to change, as they were and as they would become. */
export type ChangeData = {
  seq?: number
  project_id?: string
  kind?: 'income' | 'expense'
  category?: string
  item?: string | null
  contractor_id?: string | null
  bank_id?: string | null
  amount?: number
  entry_date?: string
  returned_on?: string
  notes?: string | null
}

/** A change to an approved entry, or to a custody return, waiting for the admin. */
export type ChangeRequest = {
  id: string
  target: 'entry' | 'return'
  action: 'add' | 'edit' | 'delete'
  entry_id: string | null
  old_data: ChangeData | null
  new_data: ChangeData | null
  reason: string | null
  created_at: string
  advance: { holder_name: string } | null
  creator: { full_name: string | null } | null
}

const COLUMNS =
  'id,target,action,entry_id,old_data,new_data,reason,created_at,advance:advances(holder_name),creator:profiles!change_requests_created_by_fkey(full_name)'

export const fetchChangeRequests = () =>
  supabase
    .from('change_requests')
    .select(COLUMNS)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .returns<ChangeRequest[]>()

/** Ids of the entries that have a request waiting (the admin sees all of them, others their own). */
export const fetchEntriesAwaitingChange = () =>
  supabase
    .from('change_requests')
    .select('entry_id')
    .eq('status', 'pending')
    .eq('target', 'entry')
    .returns<{ entry_id: string }[]>()

/** `done` is false when what the request was about changed meanwhile: nothing is applied then. */
export async function decideChange(id: string, approve: boolean, reason?: string) {
  const { data, error } = await supabase.rpc('decide_change', {
    p_id: id,
    p_approve: approve,
    p_reason: reason?.trim() ?? null,
  })
  return { failed: Boolean(error), done: data === true }
}

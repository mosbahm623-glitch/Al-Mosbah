import { offerWhatsapp } from '../core/whatsappOffer'
import { supabase } from '../supabase'
import type { ChangeRequest } from './changes'
import { enteredByOf } from '../entries/enteredBy'
import { STATUS, type OpenStatus, type DecisionStatus } from '../core/status'

export type PendingEntry = {
  id: string
  project_id: string
  seq: number
  rev: number
  kind: 'income' | 'expense'
  category: string
  item: string | null
  amount: number
  entry_date: string
  notes: string | null
  advance_id: string | null
  status: OpenStatus
  created_at: string
  reject_reason: string | null
  edit_reason: string | null
  invoices?: { count: number }[]
  project: { name: string } | null
  contractor: { name: string } | null
  bank: { name: string } | null
  creator: { full_name: string | null } | null
  entered_by_name?: string | null
  advance?: { holder_name: string } | null
}

const COLUMNS =
  'id,project_id,seq,rev,kind,category,item,amount,entry_date,notes,advance_id,status,created_at,reject_reason,edit_reason,invoices:entry_attachments(count),advance:advances(holder_name),project:projects(name),contractor:contractors(name),bank:bank_accounts(name),entered_by_name,creator:profiles!entries_created_by_profile_fkey(full_name)'

export const fetchByStatus = (status: OpenStatus) =>
  supabase
    .from('entries')
    .select(COLUMNS)
    .eq('status', status)
    .order('created_at', { ascending: true })
    .returns<PendingEntry[]>()

/**
 * Approve or reject entries as they were shown (same rev). Returns how many went through and how many were
 * skipped because someone changed them in the meantime; those need a fresh look. A rejection carries its reason.
 */
export async function decide(items: { id: string; rev: number }[], status: DecisionStatus, reason?: string) {
  const patch = status === STATUS.rejected ? { status, reject_reason: reason?.trim() ?? '' } : { status }
  const results = await Promise.all(
    items.map((it) => supabase.from('entries').update(patch).eq('id', it.id).eq('rev', it.rev).select('id')),
  )
  if (status === STATUS.approved)
    results.forEach((r, i) => {
      if (!r.error && r.data?.length) offerWhatsapp({ kind: 'entry', id: items[i].id })
    })
  const failed = results.some((r) => r.error)
  const done = results.filter((r) => !r.error && (r.data?.length ?? 0) > 0).length
  return { failed, done, skipped: items.length - done - results.filter((r) => r.error).length }
}

/**
 * Send an approved entry back to the approvals list. Only the status changes, so the number, the entry date and the
 * time it was recorded stay exactly as they were. Goes through only if nobody changed the entry since it was loaded.
 */
export async function reopenEntry(id: string, rev: number) {
  const { data, error } = await supabase
    .from('entries')
    .update({ status: STATUS.pending })
    .eq('id', id)
    .eq('rev', rev)
    .select('id')
  return !error && (data?.length ?? 0) > 0
}

/** What the approvals list can be narrowed by; an empty field does not filter. */
export type ApprovalFilter = {
  /** words that must all appear in the البيان / البند / notes */
  text: string
  /** name of the person who recorded the entry */
  who: string
  bank: string
  /** the project name */
  project: string
  /** whose custody (عهدة) */
  holder: string
  /** where the money came from: the bank, or a custody (عهدة) */
  source: '' | 'bank' | 'advance'
  /** the date of the entry (YYYY-MM-DD) */
  day: string
  /** amount range, both ends included */
  min: string
  max: string
}

export const NO_FILTER: ApprovalFilter = {
  text: '',
  who: '',
  bank: '',
  project: '',
  holder: '',
  source: '',
  day: '',
  min: '',
  max: '',
}

export const isFiltering = (f: ApprovalFilter) => Object.values(f).some((v) => v.trim() !== '')

// Arabic spelling variants should not hide a match (أ/إ/آ, ى/ي, ة/ه, diacritics)
const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')

const bound = (v: string) => (v.trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v))

/** What the filter looks at in one waiting item. A change request lists both the old and the new value. */
type Filterable = {
  text: (string | null | undefined)[]
  who: string | null | undefined
  banks: (string | null | undefined)[]
  projects: (string | null | undefined)[]
  holder: string | null | undefined
  /** the money left a custody, not a bank */
  fromAdvance: boolean
  days: (string | null | undefined)[]
  amounts: (number | null | undefined)[]
}

function matcher(f: ApprovalFilter) {
  const words = plain(f.text).split(/\s+/).filter(Boolean)
  const min = bound(f.min)
  const max = bound(f.max)
  return (x: Filterable) => {
    if (words.length) {
      const hay = plain(x.text.filter(Boolean).join(' '))
      if (!words.every((w) => hay.includes(w))) return false
    }
    if (f.who && (x.who ?? '') !== f.who) return false
    if (f.bank && !x.banks.includes(f.bank)) return false
    if (f.project && !x.projects.includes(f.project)) return false
    if (f.holder && (x.holder ?? '') !== f.holder) return false
    if (f.source === 'advance' && !x.fromAdvance) return false
    if (f.source === 'bank' && x.fromAdvance) return false
    if (f.day && !x.days.includes(f.day)) return false
    if (min === null && max === null) return true
    return x.amounts.some((a) => a != null && (min === null || a >= min) && (max === null || a <= max))
  }
}

export function filterEntries(rows: PendingEntry[], f: ApprovalFilter): PendingEntry[] {
  const match = matcher(f)
  return rows.filter((e) =>
    match({
      text: [e.item, e.category, e.notes],
      who: enteredByOf(e),
      banks: [e.bank?.name],
      projects: [e.project?.name],
      holder: e.advance?.holder_name,
      fromAdvance: Boolean(e.advance_id),
      days: [e.entry_date],
      amounts: [e.amount],
    }),
  )
}

/** A custody payment goes from the bank into the custody: it has no project and no البيان. */
export function filterInstallments(rows: PendingInstallment[], f: ApprovalFilter): PendingInstallment[] {
  const match = matcher(f)
  return rows.filter((p) =>
    match({
      text: [],
      who: p.creator?.full_name,
      banks: [p.bank?.name],
      projects: [],
      holder: p.advance?.holder_name,
      fromAdvance: false,
      days: [p.paid_on],
      amounts: [p.amount],
    }),
  )
}

/** `names` turns the ids kept inside a request into the names the filter lists. */
export function filterChanges(
  rows: ChangeRequest[],
  f: ApprovalFilter,
  names: { bank: (id?: string | null) => string | undefined; project: (id?: string | null) => string | undefined },
): ChangeRequest[] {
  const match = matcher(f)
  return rows.filter((r) => {
    const data = [r.old_data, r.new_data]
    return match({
      text: data.flatMap((d) => [d?.item, d?.category, d?.notes]),
      who: r.creator?.full_name,
      banks: data.map((d) => names.bank(d?.bank_id)),
      projects: data.map((d) => names.project(d?.project_id)),
      holder: r.advance?.holder_name,
      fromAdvance: Boolean(r.advance),
      days: data.flatMap((d) => [d?.entry_date, d?.returned_on]),
      amounts: data.map((d) => (d?.amount == null ? null : Number(d.amount))),
    })
  })
}

/** The numbers on top of the approvals page: how many, how much, and how much of it is custody (عهدة) or bank. */
export function summarize(rows: PendingEntry[]) {
  const sum = (list: PendingEntry[]) => list.reduce((t, e) => t + e.amount, 0)
  const adv = rows.filter((e) => e.advance_id)
  const bank = rows.filter((e) => !e.advance_id)
  return {
    count: rows.length,
    total: sum(rows),
    advCount: adv.length,
    advTotal: sum(adv),
    bankCount: bank.length,
    bankTotal: sum(bank),
  }
}

/** Everything waiting for the admin: entries and custody payments (this is the number on the red badge). */
export async function countPending() {
  const [entries, payments, changes] = await Promise.all([
    supabase.from('entries').select('id', { count: 'exact', head: true }).eq('status', STATUS.pending),
    supabase.from('advance_installments').select('id', { count: 'exact', head: true }).eq('status', STATUS.pending),
    supabase.from('change_requests').select('id', { count: 'exact', head: true }).eq('status', STATUS.pending),
  ])
  return (entries.count ?? 0) + (payments.count ?? 0) + (changes.count ?? 0)
}

/** What is waiting for the admin: how many and how much, entries and custody payments apart. */
export async function fetchPendingSummary() {
  const [entries, payments, changes] = await Promise.all([
    supabase
      .from('entries')
      .select('amount')
      .eq('status', STATUS.pending)
      .is('deleted_at', null)
      .returns<{ amount: number }[]>(),
    supabase.from('advance_installments').select('amount').eq('status', STATUS.pending).returns<{ amount: number }[]>(),
    supabase.from('change_requests').select('id', { count: 'exact', head: true }).eq('status', STATUS.pending),
  ])
  if (entries.error || payments.error) return { data: null, error: entries.error ?? payments.error }
  const total = (rows: { amount: number }[] | null) => (rows ?? []).reduce((s, r) => s + Number(r.amount), 0)
  return {
    data: {
      entries: { count: entries.data?.length ?? 0, total: total(entries.data) },
      payments: { count: payments.data?.length ?? 0, total: total(payments.data) },
      changes: changes.count ?? 0,
    },
    error: null,
  }
}

/** A custody payment (دفعة عهدة) recorded by the owner, waiting for the admin or sent back with a reason. */
export type PendingInstallment = {
  id: string
  advance_id: string
  amount: number
  paid_on: string
  /** the payment's own number (AD-2026-0001), given as soon as it is recorded */
  pay_no: string | null
  bank_id: string | null
  status: OpenStatus
  created_at: string
  reject_reason: string | null
  advance: { holder_name: string } | null
  bank: { name: string } | null
  creator: { full_name: string | null } | null
}

const INSTALLMENT_COLUMNS =
  'id,advance_id,amount,paid_on,pay_no,bank_id,status,created_at,reject_reason,advance:advances(holder_name),bank:bank_accounts(name),creator:profiles!advance_installments_created_by_fkey(full_name)'

export const fetchInstallmentsByStatus = (status: OpenStatus) =>
  supabase
    .from('advance_installments')
    .select(INSTALLMENT_COLUMNS)
    .eq('status', status)
    .order('created_at', { ascending: true })
    .returns<PendingInstallment[]>()

/** Approve or reject custody payments as they were shown (still in the same status). A rejection carries its reason. */
export async function decideInstallments(
  items: { id: string; status: OpenStatus }[],
  status: DecisionStatus,
  reason?: string,
) {
  const patch = status === STATUS.rejected ? { status, reject_reason: reason?.trim() ?? '' } : { status }
  const results = await Promise.all(
    items.map((it) =>
      supabase.from('advance_installments').update(patch).eq('id', it.id).eq('status', it.status).select('id'),
    ),
  )
  if (status === STATUS.approved)
    results.forEach((r, i) => {
      if (!r.error && r.data?.length) offerWhatsapp({ kind: 'custody', id: items[i].id })
    })
  const failed = results.some((r) => r.error)
  const done = results.filter((r) => !r.error && (r.data?.length ?? 0) > 0).length
  return { failed, done, skipped: items.length - done - results.filter((r) => r.error).length }
}

export type DeletedEntry = {
  id: string
  seq: number
  rev: number
  kind: 'income' | 'expense'
  category: string
  item: string | null
  amount: number
  entry_date: string
  notes: string | null
  status_before_delete: string | null
  deleted_at: string
  delete_reason: string | null
  project: string | null
  contractor: string | null
  deleted_by_name: string | null
  created_by_name: string | null
}

export const fetchDeleted = () => supabase.rpc('deleted_entries').returns<DeletedEntry[]>()

export async function restoreEntry(id: string) {
  const { data, error } = await supabase.rpc('restore_entry', { p_id: id })
  return !error && data === true
}

export const fetchProjectDeleted = (projectId: string) =>
  supabase.rpc('project_deleted_entries', { p_project: projectId }).returns<DeletedEntry[]>()

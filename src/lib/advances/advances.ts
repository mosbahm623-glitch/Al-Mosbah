import { offerWhatsapp } from '../core/whatsappOffer'
import { supabase } from '../supabase'
import { ENTRY_COLUMNS, type Entry } from '../entries/entryTypes'
import { type LiveStatus } from '../core/status'

export type AdvanceSummary = {
  id: string
  holder_name: string
  status: 'open' | 'closed'
  notes: string | null
  given: number
  spent: number
  returned: number
}

export type Installment = {
  id: string
  amount: number
  paid_on: string
  /** the payment's own number (AD-2026-0001), given as soon as it is recorded (even while it waits for approval) */
  pay_no: string | null
  /** when the payment was recorded (never changes, even if it is sent back to approvals) */
  created_at?: string
  /** the bank it was paid from (older payments have none) */
  bank_id: string | null
  /** a payment recorded by the owner waits for the admin; only approved ones count in the totals */
  status: LiveStatus
  reject_reason: string | null
  /** set when the payment is the receiving side of a transfer between custodies */
  transfer_id: string | null
}
export type AdvanceReturn = {
  id: string
  amount: number
  returned_on: string
  notes: string | null
  /** set when the return is the sending side of a transfer between custodies */
  transfer_id: string | null
}

/** What the holder still has: received − spent − returned (negative = the company owes him). */
export const advanceBalance = (a: Pick<AdvanceSummary, 'given' | 'spent' | 'returned'>) =>
  a.given - a.spent - a.returned

export const fetchAdvanceSummaries = () => supabase.rpc('advance_summaries').returns<AdvanceSummary[]>()

export const fetchInstallments = (advanceId: string) =>
  supabase
    .from('advance_installments')
    .select('id,amount,paid_on,pay_no,created_at,bank_id,status,reject_reason,transfer_id')
    .eq('advance_id', advanceId)
    .order('paid_on', { ascending: false })
    .returns<Installment[]>()

export const fetchReturns = (advanceId: string) =>
  supabase
    .from('advance_returns')
    .select('id,amount,returned_on,notes,transfer_id')
    .eq('advance_id', advanceId)
    .order('returned_on', { ascending: false })
    .returns<AdvanceReturn[]>()

export const fetchAdvanceEntries = (advanceId: string) =>
  supabase
    .from('entries')
    .select(`${ENTRY_COLUMNS},project_id,project:projects(name)`)
    .eq('advance_id', advanceId)
    .order('seq', { ascending: false })
    .returns<Entry[]>()

export type AdvanceInput = { holder_name: string; notes: string | null; holder_phone: string | null }

export const fetchAdvancePhone = (id: string) => supabase.from('advances').select('holder_phone').eq('id', id).single()

export const updateAdvance = (id: string, row: AdvanceInput) => supabase.from('advances').update(row).eq('id', id)

export const createAdvance = (row: AdvanceInput) => supabase.from('advances').insert(row).select('id').single()

export const setAdvanceStatus = (id: string, status: AdvanceSummary['status']) =>
  supabase.from('advances').update({ status }).eq('id', id)

/** Offers the WhatsApp message for the payment just recorded (shown only if it needs no approval). */
async function offered<T extends { data: unknown; error: unknown }>(query: PromiseLike<T>) {
  const r = await query
  const id = (r.data as { id: string }[] | null)?.[0]?.id
  if (!r.error && id) offerWhatsapp({ kind: 'custody', id })
  return r
}

export const addInstallment = (advanceId: string, amount: number, paidOn: string, bankId: string) =>
  offered(
    supabase
      .from('advance_installments')
      .insert({ advance_id: advanceId, amount, paid_on: paidOn, bank_id: bankId })
      .select('id'),
  )

/** installments: money handed to the holder · returns: money the holder gave back */
export type MoneyKind = 'installment' | 'return'
const MONEY_TABLE = { installment: 'advance_installments', return: 'advance_returns' } as const

/** Adds a row (no `rowId`) or edits one. `values` holds the amount, the date column and, for returns, the notes. */
export const saveAdvanceMoney = (
  kind: MoneyKind,
  advanceId: string,
  values: Record<string, unknown>,
  rowId?: string,
) =>
  rowId
    ? supabase
        .from(MONEY_TABLE[kind])
        .update(values as never)
        .eq('id', rowId)
    : kind === 'installment'
      ? offered(
          supabase
            .from('advance_installments')
            .insert({ ...values, advance_id: advanceId } as never)
            .select('id'),
        )
      : supabase.from(MONEY_TABLE[kind]).insert({ ...values, advance_id: advanceId } as never)

export const deleteAdvanceMoney = (kind: MoneyKind, rowId: string) =>
  supabase.from(MONEY_TABLE[kind]).delete().eq('id', rowId)

/** Admin only: moves money from one custody to another as a linked return + payment (no bank, no project). */
export const transferBetweenAdvances = (from: string, to: string, amount: number, date: string, notes: string | null) =>
  supabase.rpc('transfer_between_advances', { p_from: from, p_to: to, p_amount: amount, p_date: date, p_notes: notes })

/** Admin only: removes both sides of a transfer. */
export const cancelAdvanceTransfer = (id: string) => supabase.rpc('cancel_advance_transfer', { p_id: id })

/** The owner cannot write a return himself: it becomes a request that waits for the admin. */
export const requestReturnChange = (
  action: 'add' | 'edit' | 'delete',
  advanceId: string,
  rowId?: string,
  values?: { amount: number; returned_on: string; notes: string | null },
) =>
  supabase.rpc('request_return_change', {
    p_action: action,
    p_advance: advanceId,
    p_return: rowId ?? null,
    p_amount: values?.amount ?? null,
    p_date: values?.returned_on ?? null,
    p_notes: values?.notes ?? null,
  })

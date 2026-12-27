import { supabase } from '../supabase'
import { STATUS } from '../core/status'

export type BankSummary = {
  id: string
  name: string
  logo: string | null
  opening_balance: number
  income: number
  expenses: number
  /** money moved into this bank from another one */
  transfers_in: number
  /** money moved out of this bank to another one */
  transfers_out: number
}

export type BankMovement = {
  id: string
  /** null for a custody payment (it has no entry number) */
  seq: number | null
  kind: 'income' | 'expense' | 'transfer_in' | 'transfer_out'
  entry_date: string
  category: string
  item: string | null
  notes: string | null
  amount: number
  /** null for a custody payment, shown under "عهد" */
  project_id: string | null
  project_name: string
  contractor: string | null
  /** when it was recorded; places the lines that have no entry number */
  created_at: string
}

/** Current balance = opening + money in + transfers in − money out − transfers out. */
export const bankBalance = (
  b: Pick<BankSummary, 'opening_balance' | 'income' | 'expenses' | 'transfers_in' | 'transfers_out'>,
) => b.opening_balance + b.income + b.transfers_in - b.expenses - b.transfers_out

/** +amount when the movement adds money to the bank, −amount when it takes money out. */
export const movementSign = (m: Pick<BankMovement, 'kind'>) =>
  m.kind === 'income' || m.kind === 'transfer_in' ? 1 : -1

/**
 * Movements by entry number, lowest first. Custody payments, contractor payments and transfers have no
 * entry number, so each one goes right after the last entry that was recorded before it.
 */
export function bySeq(rows: readonly BankMovement[]): BankMovement[] {
  const time = (m: BankMovement) => Date.parse(m.created_at) || 0
  const numbered = rows.filter((m) => m.seq !== null)
  const place = (m: BankMovement) => {
    if (m.seq !== null) return m.seq
    const at = time(m)
    return numbered.reduce((max, n) => (time(n) <= at && n.seq! > max ? n.seq! : max), 0)
  }
  return rows
    .map((m) => ({ m, at: place(m) }))
    .sort((a, b) => a.at - b.at || Number(a.m.seq === null) - Number(b.m.seq === null) || time(a.m) - time(b.m))
    .map((r) => r.m)
}

/**
 * البند and البيان of a movement as shown on screen. An income is recorded with one text only, kept in `category`
 * (see IncomeLabelField), so that text is its البيان and its البند is just «وارد».
 */
export const movementText = (m: Pick<BankMovement, 'kind' | 'category' | 'item'>) =>
  m.kind === 'income' && !m.item?.trim()
    ? { category: 'وارد', item: m.category }
    : { category: m.category, item: m.item }

/** Banks that stay off the dashboard card (the catch-all «أخرى»). */
const HIDDEN_ON_DASHBOARD = ['أخرى']

/** The banks the dashboard shows, biggest balance first, with their total. */
export function dashboardBanks(list: BankSummary[]) {
  const banks = list
    .filter((b) => !HIDDEN_ON_DASHBOARD.includes(b.name.trim()))
    .map((b) => ({ id: b.id, name: b.name, logo: b.logo, balance: bankBalance(b) }))
    .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name, 'ar'))
  return { banks, total: banks.reduce((sum, b) => sum + b.balance, 0) }
}

export const fetchBankSummaries = () => supabase.rpc('bank_summaries').returns<BankSummary[]>()
export const fetchBankMovements = (bankId: string) =>
  supabase.rpc('bank_movements', { p_bank: bankId }).returns<BankMovement[]>()

export type BankTransferInput = {
  from_bank: string
  to_bank: string
  amount: number
  transfer_date: string
  notes: string | null
}

/** Moves money from one bank to another (the first goes down, the second goes up by the same amount). */
export const saveBankTransfer = (row: BankTransferInput) => supabase.from('bank_transfers').insert(row)

/** Removes a transfer (a wrong one); both balances go back. */
export const deleteBankTransfer = (id: string) => supabase.from('bank_transfers').delete().eq('id', id)

export type BankInput = { name: string; opening_balance: number }

/** A new bank account, or (with an id) an edit of an existing one. */
export const saveBank = (row: BankInput, id?: string) =>
  id ? supabase.from('bank_accounts').update(row).eq('id', id) : supabase.from('bank_accounts').insert(row)

/** Per-project in / out of one bank. */
export function byProject(rows: BankMovement[]) {
  const map = new Map<string, { id: string; name: string; income: number; expenses: number }>()
  for (const m of rows) {
    if (m.kind === 'transfer_in' || m.kind === 'transfer_out') continue
    const key = m.project_id ?? ''
    const p = map.get(key) ?? { id: key, name: m.project_name, income: 0, expenses: 0 }
    if (m.kind === 'income') p.income += m.amount
    else p.expenses += m.amount
    map.set(key, p)
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'ar'))
}

export type BankToday = Record<string, { income: number; expenses: number }>

/** Approved money in and out today, per bank (entries, custody payments and contractor payments). */
export async function fetchBankToday(day: string) {
  const [entries, payments, contractors] = await Promise.all([
    supabase
      .from('entries')
      .select('bank_id,kind,amount')
      .eq('entry_date', day)
      .eq('status', STATUS.approved)
      .is('deleted_at', null)
      .returns<{ bank_id: string | null; kind: 'income' | 'expense'; amount: number }[]>(),
    supabase
      .from('advance_installments')
      .select('bank_id,amount')
      .eq('paid_on', day)
      .eq('status', STATUS.approved)
      .returns<{ bank_id: string | null; amount: number }[]>(),
    supabase
      .from('contractor_transactions')
      .select('bank_id,amount')
      .eq('txn_date', day)
      .eq('kind', 'payment')
      .returns<{ bank_id: string | null; amount: number }[]>(),
  ])
  const failed = entries.error ?? payments.error ?? contractors.error
  if (failed) return { data: null, error: failed }
  const out: BankToday = {}
  const add = (id: string | null, key: 'income' | 'expenses', amount: number) => {
    if (!id) return
    out[id] ??= { income: 0, expenses: 0 }
    out[id][key] += Number(amount)
  }
  for (const e of entries.data ?? []) add(e.bank_id, e.kind === 'income' ? 'income' : 'expenses', e.amount)
  for (const p of [...(payments.data ?? []), ...(contractors.data ?? [])]) add(p.bank_id, 'expenses', p.amount)
  return { data: out, error: null }
}

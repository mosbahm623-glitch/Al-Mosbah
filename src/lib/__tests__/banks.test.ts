import { describe, expect, it } from 'vitest'
import {
  bankBalance,
  byProject,
  bySeq,
  dashboardBanks,
  movementSign,
  movementText,
  type BankMovement,
  type BankSummary,
} from '../banks/banks'

const bank = (name: string, opening: number, income: number, expenses: number): BankSummary => ({
  id: name,
  name,
  logo: null,
  opening_balance: opening,
  income,
  expenses,
  transfers_in: 0,
  transfers_out: 0,
})

describe('dashboardBanks', () => {
  it('leaves out «أخرى», sorts by balance and totals the rest', () => {
    const r = dashboardBanks([
      bank('CIB', -155456.95, 10177081, 10020513),
      bank('أخرى', 469200, 439000, 908200),
      bank('Al Ahly', -157882.82, 1705000, 1439910),
      bank('Cash', 252667, 2304315, 2556982),
    ])
    expect(r.banks.map((b) => b.name)).toEqual(['Al Ahly', 'CIB', 'Cash'])
    expect(Math.round(r.total * 100) / 100).toBe(108318.23)
    expect(r.banks[0]).toMatchObject({ name: 'Al Ahly', logo: null })
  })
  it('is empty when there is no bank', () => {
    expect(dashboardBanks([])).toEqual({ banks: [], total: 0 })
  })
})

describe('bank transfers', () => {
  it('adds transfers in and subtracts transfers out of the balance', () => {
    const b = { ...bank('CIB', 1000, 500, 200), transfers_in: 300, transfers_out: 800 }
    expect(bankBalance(b)).toBe(800)
  })
  it('signs a movement by direction', () => {
    expect(movementSign({ kind: 'income' })).toBe(1)
    expect(movementSign({ kind: 'transfer_in' })).toBe(1)
    expect(movementSign({ kind: 'expense' })).toBe(-1)
    expect(movementSign({ kind: 'transfer_out' })).toBe(-1)
  })
  it('keeps transfers out of the per-project table', () => {
    const m = (kind: BankMovement['kind'], project_id: string | null): BankMovement => ({
      id: kind,
      seq: null,
      kind,
      entry_date: '2026-11-17',
      category: '',
      item: null,
      notes: null,
      amount: 100,
      project_id,
      project_name: project_id ?? 'تحويل',
      contractor: null,
      created_at: '2026-11-17T09:00:00Z',
    })
    expect(byProject([m('income', 'p1'), m('transfer_out', null)])).toEqual([
      { id: 'p1', name: 'p1', income: 100, expenses: 0 },
    ])
  })
})

describe('bySeq', () => {
  const m = (id: string, seq: number | null, entry_date: string, created_at: string): BankMovement => ({
    id,
    seq,
    kind: 'expense',
    entry_date,
    category: '',
    item: null,
    notes: null,
    amount: 1,
    project_id: null,
    project_name: '',
    contractor: null,
    created_at,
  })
  it('orders by entry number, not by date', () => {
    const rows = [m('b', 12, '2026-12-01', '2026-12-05T10:00:00Z'), m('a', 11, '2026-12-04', '2026-12-04T10:00:00Z')]
    expect(bySeq(rows).map((r) => r.id)).toEqual(['a', 'b'])
  })
  it('puts a line without a number after the last entry recorded before it', () => {
    const rows = [
      m('custody', null, '2026-12-01', '2026-12-04T12:00:00Z'),
      m('c', 13, '2026-12-05', '2026-12-05T10:00:00Z'),
      m('a', 11, '2026-12-04', '2026-12-04T10:00:00Z'),
      m('early', null, '2026-12-09', '2026-12-01T10:00:00Z'),
    ]
    expect(bySeq(rows).map((r) => r.id)).toEqual(['early', 'a', 'custody', 'c'])
  })
})

describe('movementText', () => {
  it('shows the text of an income as its item', () => {
    expect(movementText({ kind: 'income', category: 'دفعة العميل', item: null })).toEqual({
      category: 'وارد',
      item: 'دفعة العميل',
    })
  })
  it('keeps the category and item of an income that has both, and of an expense', () => {
    const both = { category: 'وارد', item: 'ايجار سقالة' }
    expect(movementText({ kind: 'income', ...both })).toEqual(both)
    expect(movementText({ kind: 'expense', category: 'سباكة', item: null })).toEqual({ category: 'سباكة', item: null })
  })
})

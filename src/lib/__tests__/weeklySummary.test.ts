import { describe, expect, it, vi } from 'vitest'

vi.mock('../supabase', () => ({ supabase: { rpc: vi.fn() } }))

import { pendingByWho, spendByProject, weekRange } from '../reports/weeklySummary'

describe('weekRange', () => {
  it('is seven days ending today, both included', () => {
    expect(weekRange('2026-12-03')).toEqual({ from: '2026-11-27', to: '2026-12-03' })
  })
  it('crosses a month and a year', () => {
    expect(weekRange('2026-01-03')).toEqual({ from: '2025-12-28', to: '2026-01-03' })
  })
})

describe('spendByProject', () => {
  const row = (name: string | null, amount: number) => ({
    amount,
    project: name ? { name } : null,
  })

  it('totals everything and lists the biggest projects first', () => {
    const r = spendByProject([row('أ', 100.1), row('ب', 300), row('أ', 100.2), row('ج', 50)], 2)
    expect(r.total).toBe(550.3)
    expect(r.top).toEqual([
      { name: 'ب', total: 300 },
      { name: 'أ', total: 200.3 },
    ])
  })

  it('has nothing to list for an empty week', () => {
    expect(spendByProject([])).toEqual({ total: 0, top: [] })
  })

  it('names the rows that have no project', () => {
    expect(spendByProject([row(null, 5)]).top[0].name).toBe('بدون مشروع')
  })
})

describe('pendingByWho', () => {
  const now = new Date('2026-12-03T12:00:00Z')
  it('groups by who recorded and puts the longest wait first', () => {
    const r = pendingByWho(
      [
        { creator: { full_name: 'أحمد' }, created_at: '2026-12-02T12:00:00Z' },
        { creator: { full_name: 'أحمد' }, created_at: '2026-12-03T10:00:00Z' },
        { creator: null, entered_by_name: 'محمد', created_at: '2026-11-29T12:00:00Z' },
      ],
      now,
    )
    expect(r).toEqual([
      { who: 'محمد', count: 1, oldestDays: 4 },
      { who: 'أحمد', count: 2, oldestDays: 1 },
    ])
  })
})

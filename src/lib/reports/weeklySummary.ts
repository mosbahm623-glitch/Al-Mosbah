import { supabase } from '../supabase'
import { toCents } from '../core/money'

export type WeeklySettings = { enabled: boolean; to_admin: boolean; to_owner: boolean }

export type LowAdvance = { holder_name: string; balance: number; threshold: number | null }

/** Admin only. */
export const fetchWeeklySettings = () => supabase.rpc('weekly_summary_settings').returns<WeeklySettings>()

/** Admin only. */
export const saveWeeklySettings = (s: WeeklySettings) =>
  supabase.rpc('save_weekly_summary_settings', { p_enabled: s.enabled, p_admin: s.to_admin, p_owner: s.to_owner })

/** Admin and owner. Open custodies below zero or below the limit set in the custody alert settings. */
export const fetchLowAdvances = () => supabase.rpc('weekly_low_advances').returns<LowAdvance[]>()

/** The seven days ending on `today` (both included), as ISO dates. */
export function weekRange(today: string): { from: string; to: string } {
  const [y, m, d] = today.split('-').map(Number)
  const start = new Date(Date.UTC(y, m - 1, d - 6))
  return { from: start.toISOString().slice(0, 10), to: today }
}

/** Total spent and the projects that took the most, biggest first. */
export function spendByProject(rows: { amount: number; project: { name: string } | null }[], limit = 5) {
  const totals = new Map<string, number>()
  let all = 0
  for (const r of rows) {
    const cents = toCents(r.amount)
    all += cents
    const name = r.project?.name ?? 'بدون مشروع'
    totals.set(name, (totals.get(name) ?? 0) + cents)
  }
  const top = [...totals]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ar'))
    .slice(0, limit)
    .map(([name, cents]) => ({ name, total: cents / 100 }))
  return { total: all / 100, top }
}

export type PendingGroup = { who: string; count: number; oldestDays: number }

/** Pending entries grouped by who recorded them, the group with the oldest waiting entry first. */
export function pendingByWho(
  entries: { creator?: { full_name: string | null } | null; entered_by_name?: string | null; created_at?: string }[],
  now: Date,
) {
  const groups = new Map<string, { count: number; oldest: number }>()
  for (const e of entries) {
    const who = e.creator?.full_name ?? e.entered_by_name ?? 'غير معروف'
    const at = e.created_at ? new Date(e.created_at).getTime() : now.getTime()
    const g = groups.get(who)
    if (g) {
      g.count += 1
      g.oldest = Math.min(g.oldest, at)
    } else groups.set(who, { count: 1, oldest: at })
  }
  return [...groups]
    .map(([who, g]): PendingGroup => ({
      who,
      count: g.count,
      oldestDays: Math.max(0, Math.floor((now.getTime() - g.oldest) / 86_400_000)),
    }))
    .sort((a, b) => b.oldestDays - a.oldestDays || b.count - a.count)
}

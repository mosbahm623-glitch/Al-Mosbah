import { useCallback, useMemo, useState } from 'react'
import { Printer, Settings } from 'lucide-react'
import PageHead from '../../components/PageHead'
import DataGrid from '../../components/DataGrid'
import PrintTables from '../../components/PrintTables'
import { Kpis, Signatures } from '../../components/PaperExtras'
import { useAuth } from '../../auth/AuthProvider'
import { fetchApprovedExpenses } from '../../lib/entries/entries'
import { fetchEntriesByStatus } from '../../lib/entries/entries'
import { fetchBankSummaries, bankBalance } from '../../lib/banks/banks'
import { dateText, money, todayISO, todayText } from '../../lib/core/format'
import { useAsync } from '../../lib/core/useAsync'
import { printAs } from '../../lib/export/reportFileName'
import type { Section } from '../../lib/core/tableTypes'
import {
  fetchLowAdvances,
  pendingByWho,
  spendByProject,
  weekRange,
  type LowAdvance,
} from '../../lib/reports/weeklySummary'
import WeeklySettingsDialog from './WeeklySettingsDialog'

const when = (days: number) => (days === 0 ? 'النهارده' : days === 1 ? 'من يوم' : `من ${days} يوم`)

const lowText = (a: LowAdvance) => (a.balance < 0 ? 'رصيد بالسالب' : `تحت الحد ${money(a.threshold ?? 0)}`)

/** Last seven days at a glance: spending, the busiest projects, bank balances, low custodies, entries waiting. */
export default function WeeklySummary() {
  const { isAdmin, profile } = useAuth()
  const today = todayISO()
  const { from, to } = useMemo(() => weekRange(today), [today])
  const [settings, setSettings] = useState(false)
  const [now] = useState(() => new Date())

  const expenses = useAsync(
    useCallback(async () => {
      const rows = await fetchApprovedExpenses(from, to)
      return { data: rows, error: rows === null }
    }, [from, to]),
  )
  const banks = useAsync(fetchBankSummaries)
  const pending = useAsync(
    useCallback(async () => {
      const rows = await fetchEntriesByStatus(['pending'], '')
      return { data: rows, error: rows === null }
    }, []),
  )
  const low = useAsync(fetchLowAdvances)

  const failed = expenses.failed || banks.failed || pending.failed || low.failed
  const ready = expenses.data && banks.data && pending.data && low.data

  const view = useMemo(() => {
    if (!expenses.data || !banks.data || !pending.data || !low.data) return null
    const spend = spendByProject(expenses.data)
    const bankRows = banks.data.map((b) => ({ name: b.name, balance: bankBalance(b) }))
    const groups = pendingByWho(pending.data, now)
    const sections: Section[] = [
      {
        heading: 'أكتر المشاريع صرفاً',
        cols: [{ h: 'المشروع' }, { h: 'المصروف', kind: 'money' }],
        rows: spend.top.map((p) => [p.name, p.total]),
        empty: 'مفيش مصروفات الأسبوع ده.',
      },
      {
        heading: 'رصيد البنوك',
        cols: [{ h: 'البنك' }, { h: 'الرصيد', kind: 'money' }],
        rows: bankRows.map((b) => [b.name, b.balance]),
        footer: ['الإجمالي', bankRows.reduce((t, b) => t + Math.round(b.balance * 100), 0) / 100],
        empty: 'مفيش بنوك.',
      },
      {
        heading: 'عُهد منخفضة',
        cols: [{ h: 'صاحب العهدة' }, { h: 'الحالة' }, { h: 'الرصيد', kind: 'money' }],
        rows: low.data.map((a) => [a.holder_name, lowText(a), a.balance]),
        empty: 'مفيش عهدة تحت الحد.',
      },
      {
        heading: 'قيود معلقة',
        cols: [{ h: 'المدخل' }, { h: 'عدد القيود', kind: 'int' }, { h: 'أقدم قيد' }],
        rows: groups.map((g) => [g.who, g.count, when(g.oldestDays)]),
        empty: 'مفيش قيود معلقة.',
      },
    ]
    return { spend, sections, pendingCount: pending.data.length, lowCount: low.data.length }
  }, [expenses.data, banks.data, pending.data, low.data, now])

  const saveAs = `ملخص الأسبوع ${dateText(to)}`

  return (
    <div className="page-stack report-page">
      <PageHead title="ملخص الأسبوع" note={`من ${dateText(from)} إلى ${dateText(to)}`} />
      <div className="report-bar no-print">
        <div className="head-actions">
          <button className="btn btn-icon" onClick={() => printAs(saveAs)} disabled={!view}>
            <Printer size={18} aria-hidden="true" />
            طباعة / PDF
          </button>
          {isAdmin && (
            <button className="btn btn-ghost btn-icon" onClick={() => setSettings(true)}>
              <Settings size={18} aria-hidden="true" />
              إعدادات التذكير
            </button>
          )}
        </div>
      </div>
      {failed && (
        <p className="msg msg-error no-print" role="alert">
          الملخص ما اتحمّلش، جرّب تاني
        </p>
      )}
      {!ready && !failed && <p className="muted no-print">جارٍ التحميل...</p>}

      {view && (
        <article className="paper">
          <header className="paper-head">
            <div>
              <div className="paper-brand">Legacy ERP</div>
              <h1>ملخص الأسبوع</h1>
            </div>
            <dl className="paper-meta">
              <div>
                <dt>من</dt>
                <dd>{dateText(from)}</dd>
              </div>
              <div>
                <dt>إلى</dt>
                <dd>{dateText(to)}</dd>
              </div>
              <div>
                <dt>تاريخ التقرير</dt>
                <dd>{todayText()}</dd>
              </div>
              {profile?.full_name && (
                <div>
                  <dt>أعدّه</dt>
                  <dd>{profile.full_name}</dd>
                </div>
              )}
            </dl>
          </header>

          <Kpis
            items={[
              { label: 'مصروف الأسبوع', value: money(view.spend.total), tone: 'err' },
              { label: 'قيود معلقة', value: String(view.pendingCount), tone: 'warn' },
              {
                label: 'عُهد منخفضة',
                value: String(view.lowCount),
                tone: view.lowCount > 0 ? 'err' : 'neutral',
                neg: view.lowCount > 0,
              },
            ]}
          />

          <div className="screen-only">
            {view.sections.map((s) => (
              <DataGrid key={s.heading} section={s} />
            ))}
          </div>
          <PrintTables sections={view.sections.map((s) => ({ ...s, bar: true }))} />
          <Signatures />
        </article>
      )}

      {settings && <WeeklySettingsDialog onClose={() => setSettings(false)} />}
    </div>
  )
}

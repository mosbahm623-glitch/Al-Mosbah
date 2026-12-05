import { useCallback, useMemo, useState } from 'react'
import TableReport from '../../components/TableReport'
import type { Cell, Section } from '../../lib/core/tableTypes'
import { money, monthLabel, periodText, todayISO } from '../../lib/core/format'
import { fetchContractorLedger, type Spent } from '../../lib/contractors/contractors'
import { inRange, monthTotals, projectGroups } from '../../lib/reports/reportBuilders'
import { useAsync } from '../../lib/core/useAsync'
import { toCents } from '../../lib/core/money'
import { filterMeta, matches, type ReportFilter } from '../../lib/reports/reportFilter'

/**
 * Everything recorded under one contractor's name (the total, by month, and by project with a subtotal each). Closed projects are left out unless asked for.
 */
export default function ContractorStatement({
  id,
  name,
  from,
  to,
  filter,
  includeClosed,
}: {
  id: string
  name: string
  from: string
  to: string
  filter: ReportFilter
  includeClosed: boolean
}) {
  const load = useCallback(async () => {
    const ledger = await fetchContractorLedger(id)
    return { data: ledger, error: ledger === null }
  }, [id])
  const [withMonths, setWithMonths] = useState(true)
  const { data, failed } = useAsync<{ spent: Spent[] }>(load)

  const view = useMemo(() => {
    if (!data) return null
    const spent = data.spent.filter(
      (e) =>
        inRange(e.entry_date, from, to) &&
        (includeClosed || e.project?.status !== 'closed') &&
        matches(filter, { project: e.project?.name, category: e.category }),
    )
    return {
      spent,
      spentTotal: spent.reduce((s, e) => s + toCents(e.amount), 0) / 100,
      months: monthTotals(spent),
      groups: projectGroups(spent),
    }
  }, [data, from, to, filter, includeClosed])

  if (failed) return <p className="msg msg-error">مقدرناش نحمّل الكشف، جرّب تاني</p>
  if (!view) return <p className="muted">جارٍ التحميل...</p>
  const { spent, spentTotal, months, groups } = view

  return (
    <TableReport
      title={`كشف حساب مقاول: ${name}`}
      filename={`Legacy ERP - كشف مقاول ${name} - ${todayISO()}.xlsx`}
      meta={[
        { label: 'المقاول', value: name },
        { label: 'الفترة', value: periodText(from, to) },
        { label: 'المشاريع المقفولة', value: includeClosed ? 'مضمّنة' : 'مستبعدة' },
        ...filterMeta(filter),
      ]}
      kpis={[
        { label: 'إجمالي المصروفات المسجلة باسمه', value: money(spentTotal), tone: 'err' },
        { label: 'عدد القيود', value: String(spent.length), tone: 'blue' },
      ]}
      controls={
        <label className="check">
          <input type="checkbox" checked={withMonths} onChange={(e) => setWithMonths(e.target.checked)} />
          التوزيع الشهري
        </label>
      }
      sections={[
        ...((withMonths
          ? [
              {
                heading: 'التوزيع الشهري',
                cols: [{ h: 'الشهر' }, { h: 'عدد القيود', kind: 'int' }, { h: 'المبلغ', kind: 'money' }],
                rows: months.map((m): Cell[] => [monthLabel(m.month), m.count, m.total]),
                footer: ['الإجمالي', spent.length, spentTotal],
                empty: 'مفيش قيود مسجلة باسمه في الفترة دي.',
              },
            ]
          : []) as Section[]),
        ...groups.map((g): Section => ({
          heading: `تفاصيل المصروفات: ${g.name}`,
          cols: [
            { h: 'رقم', kind: 'int' },
            { h: 'التاريخ', kind: 'date' },
            { h: 'البند' },
            { h: 'البيان' },
            { h: 'المبلغ', kind: 'money' },
          ],
          rows: g.rows.map((e): Cell[] => [e.seq, e.entry_date, e.category, e.item, e.amount]),
          footer: [`إجمالي ${g.name}`, null, null, null, g.total],
        })),
      ]}
      signers={[
        { role: 'محاسب', name: 'محمود مصباح' },
        { role: 'اعتماد', name: 'م/ محمد شكري' },
      ]}
    />
  )
}

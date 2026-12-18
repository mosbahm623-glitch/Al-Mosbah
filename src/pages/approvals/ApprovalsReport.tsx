import { enteredByOf } from '../../lib/entries/enteredBy'
import { useCallback, useMemo, useState } from 'react'
import Segmented from '../../components/Segmented'
import TableReport from '../../components/TableReport'
import type { Cell } from '../../lib/core/tableTypes'
import { dateText, money } from '../../lib/core/format'
import { kindLabel } from '../../lib/entries/entryKind'
import { fetchDecidedOn, type DecidedEntry as Decided } from '../../lib/entries/entries'
import { fetchInstallmentsDecidedOn } from '../../lib/approvals/decidedInstallments'
import { useAsync } from '../../lib/core/useAsync'
import { toCents } from '../../lib/core/money'
import { NO_FILTER, filterMeta, matches, type ReportFilter } from '../../lib/reports/reportFilter'
import { STATUS } from '../../lib/core/status'

const timeText = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

/** What was approved or rejected on one day, whatever the date of the entries themselves. */
export default function ApprovalsReport({ day, filter = NO_FILTER }: { day: string; filter?: ReportFilter }) {
  const load = useCallback(async () => {
    const rows = await fetchDecidedOn(day)
    return { data: rows, error: rows === null }
  }, [day])
  const { data, failed } = useAsync<Decided[]>(load)
  const loadPayments = useCallback(async () => {
    const rows = await fetchInstallmentsDecidedOn(day)
    return { data: rows, error: rows === null }
  }, [day])
  const pay = useAsync(loadPayments)
  const [which, setWhich] = useState<'entries' | 'custody'>('entries')

  const view = useMemo(() => {
    const rows = (data ?? []).filter((e) =>
      matches(filter, {
        project: e.project?.name,
        contractor: e.contractor?.name,
        bank: e.bank?.name,
        category: e.category,
      }),
    )
    const sum = (f: (e: Decided) => boolean) => rows.filter(f).reduce((t, e) => t + toCents(e.amount), 0) / 100
    const ok = (e: Decided) => e.status === STATUS.approved
    return {
      rows,
      approved: rows.filter(ok).length,
      rejected: rows.filter((e) => !ok(e)).length,
      income: sum((e) => ok(e) && e.kind === 'income'),
      expense: sum((e) => ok(e) && e.kind === 'expense'),
    }
  }, [data, filter])

  if (failed || pay.failed) return <p className="msg msg-error">مقدرناش نحمّل التقرير، جرّب تاني</p>
  if (!data || !pay.data) return <p className="muted">جارٍ التحميل...</p>

  const payRows = pay.data
  const payOk = payRows.filter((p) => p.status === STATUS.approved)
  const payNo = payRows.filter((p) => p.status !== STATUS.approved)
  const payNoTotal = payNo.reduce((t, p) => t + toCents(p.amount), 0) / 100
  const payTotal = payOk.reduce((t, p) => t + toCents(p.amount), 0) / 100
  const title = `الموافقات: ${dateText(day)}`
  return (
    <TableReport
      title={title}
      filename={`Legacy ERP - موافقات ${day}.xlsx`}
      screenSection={which === 'entries' ? 0 : 1}
      controls={
        <Segmented
          label="العرض"
          value={which}
          options={[
            { value: 'entries', label: `القيود (${view.rows.length})` },
            { value: 'custody', label: `دفعات العهد (${payRows.length})` },
          ]}
          onChange={setWhich}
        />
      }
      meta={[{ label: 'يوم القرار', value: dateText(day) }, ...filterMeta(filter)]}
      kpis={[
        { label: 'اتوافق عليه', value: String(view.approved), tone: 'ok' },
        { label: 'وارد مقبول', value: money(view.income), tone: 'ok' },
        { label: 'مصروف مقبول', value: money(view.expense), tone: 'err' },
        { label: 'اترفض', value: String(view.rejected), tone: 'warn' },
        {
          label: 'دفعات عهد اتوافق عليها',
          value: `${payOk.length} ${payOk.length === 1 ? 'دفعة' : 'دفعات'} | ${money(payTotal)} ج.م`,
          tone: 'ok',
        },
        {
          label: 'دفعات عهد اترفضت',
          value: `${payNo.length} ${payNo.length === 1 ? 'دفعة' : 'دفعات'} | ${money(payNoTotal)} ج.م`,
          tone: 'warn',
        },
      ]}
      sections={[
        {
          cols: [
            { h: 'الوقت' },
            { h: 'رقم', kind: 'int' },
            { h: 'تاريخ القيد', kind: 'date' },
            { h: 'المشروع' },
            { h: 'النوع' },
            { h: 'البند' },
            { h: 'البيان' },
            { h: 'سجّله' },
            { h: 'القرار' },
            { h: 'بواسطة' },
            { h: 'المبلغ', kind: 'money' },
          ],
          rows: view.rows.map((e): Cell[] => [
            timeText(e.decided_at),
            e.seq,
            e.entry_date,
            e.project?.name ?? null,
            kindLabel(e),
            e.category,
            e.item,
            enteredByOf(e),
            e.status === STATUS.approved ? 'موافقة' : 'رفض',
            e.decider?.full_name ?? null,
            e.amount,
          ]),
          footer: [`عدد القرارات: ${view.rows.length}`, ...Array(9).fill(null), null],
          empty: 'مفيش قرارات اتاخدت في اليوم ده.',
        },
        {
          heading: 'دفعات العهد',
          cols: [
            { h: 'الوقت' },
            { h: 'رقم' },
            { h: 'تاريخ الدفعة', kind: 'date' },
            { h: 'صاحب العهدة' },
            { h: 'البنك' },
            { h: 'سجّلها' },
            { h: 'القرار' },
            { h: 'بواسطة' },
            { h: 'المبلغ', kind: 'money' },
          ],
          rows: payRows.map((p): Cell[] => [
            timeText(p.decided_at),
            p.pay_no,
            p.paid_on,
            p.advance?.holder_name ?? null,
            p.bank?.name ?? null,
            p.creator?.full_name ?? null,
            p.status === STATUS.approved ? 'موافقة' : 'رفض',
            p.decider?.full_name ?? null,
            p.amount,
          ]),
          footer: [`عدد الدفعات: ${payRows.length}`, ...Array(7).fill(null), null],
          empty: 'مفيش دفعات عهد اتقرر فيها في اليوم ده.',
        },
      ]}
      note="القيود ودفعات العهد اللي الأدمن سجّلها بنفسه بتتقبل تلقائي ومش بتظهر هنا، التقرير ده لقرارات الموافقة والرفض بس. لو قيد اتعدّل بعد القرار بيرجع معلّق ويطلع من التقرير لحد ما يتقرر فيه تاني."
    />
  )
}

import { useState, type ReactNode } from 'react'
import { FileSpreadsheet, Printer } from 'lucide-react'
import { todayText } from '../lib/core/format'
import type { Kpi, Section } from '../lib/core/tableTypes'
import { exportTableExcel } from '../lib/export/exportTableExcel'
import { printAs, reportFileName } from '../lib/export/reportFileName'
import { usePreparedBy } from '../auth/usePreparedBy'
import { Kpis, Signatures } from './PaperExtras'
import DataGrid from './DataGrid'
import PrintTables from './PrintTables'

type Props = {
  title: string
  filename: string
  meta?: { label: string; value: string }[]
  kpis?: Kpi[]
  sections: Section[]
  note?: string
  /** choices shown next to the print and Excel buttons (never printed) */
  controls?: ReactNode
  /** named signature lines in place of the usual blank ones */
  signers?: { role: string; name: string }[]
  /** the screen shows only this table (print and Excel keep all of them) */
  screenSection?: number
}

/** A printable table report: header, summary cards, one or more tables with totals, signatures. Print and Excel come with it. */
export default function TableReport({
  title,
  filename,
  meta = [],
  kpis,
  sections,
  note,
  controls,
  signers,
  screenSection,
}: Props) {
  const preparedBy = usePreparedBy()
  const [today] = useState(() => todayText())
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const empty = sections.every((s) => s.rows.length === 0)
  const chosen = (label: string) => meta.find((m) => m.label === label && m.value !== 'كل المشاريع')?.value
  const saveAs = reportFileName(filename.replace(/^Legacy ERP - |\.xlsx$/g, ''), chosen('المقاول'), chosen('المشروع'))

  async function excel() {
    setBusy(true)
    setFailed(false)
    try {
      await exportTableExcel({ title, sheet: title, filename: `${saveAs}.xlsx`, meta, kpis, sections })
    } catch {
      setFailed(true)
    }
    setBusy(false)
  }

  return (
    <div className="page-stack report-page">
      <div className="report-bar no-print">
        {controls}
        <div className="head-actions">
          <button className="btn btn-icon" onClick={() => printAs(saveAs)} disabled={empty}>
            <Printer size={18} aria-hidden="true" />
            طباعة / PDF
          </button>
          <button className="btn btn-ghost btn-icon" onClick={() => void excel()} disabled={busy || empty}>
            <FileSpreadsheet size={18} aria-hidden="true" />
            {busy ? 'جارٍ التجهيز...' : 'Excel'}
          </button>
        </div>
      </div>
      {failed && <p className="msg msg-error no-print">ملف الإكسل ما اتجهزش، جرّب تاني</p>}

      <article className="paper">
        <header className="paper-head">
          <div>
            <div className="paper-brand">Legacy ERP</div>
            <h1>{title}</h1>
          </div>
          <dl className="paper-meta">
            {meta.map((m) => (
              <div key={m.label}>
                <dt>{m.label}</dt>
                <dd>{m.value}</dd>
              </div>
            ))}
            <div>
              <dt>تاريخ التقرير</dt>
              <dd>{today}</dd>
            </div>
            {preparedBy && (
              <div>
                <dt>أعدّه</dt>
                <dd>{preparedBy}</dd>
              </div>
            )}
          </dl>
        </header>

        {kpis && <Kpis items={kpis} />}

        <div className="screen-only">
          {sections.map((s, i) =>
            screenSection === undefined || screenSection === i ? <DataGrid key={s.heading ?? i} section={s} /> : null,
          )}
        </div>

        <PrintTables sections={sections} ledger />

        {note && <p className="muted small note">{note}</p>}
        <Signatures signers={signers} />
        <footer className="paper-foot">
          Legacy ERP · {title} · {today}
        </footer>
      </article>
    </div>
  )
}

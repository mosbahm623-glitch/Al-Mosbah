import { useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { NO_FILTER, isFiltering, type ApprovalFilter } from '../../lib/approvals/approvals'

type Props = {
  filter: ApprovalFilter
  onChange: (next: ApprovalFilter) => void
  /** who recorded the entries on screen, and the banks they used: the choices of the two lists */
  names: string[]
  banks: string[]
  projects: string[]
  holders: string[]
}

/** The search fields above the approvals list. An empty field does not filter. */
export default function ApprovalFilters({ filter, onChange, names, banks, projects, holders }: Props) {
  const setF = (patch: Partial<ApprovalFilter>) => onChange({ ...filter, ...patch })
  // on a phone the fields stay closed so the entries are on screen; a wide screen always shows them
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className="btn btn-ghost btn-icon appr-filters-toggle"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <SlidersHorizontal size={18} aria-hidden="true" />
        {open ? 'إخفاء الفلتر' : isFiltering(filter) ? 'الفلتر (شغّال)' : 'فلتر'}
      </button>
      <section className={open ? 'card appr-filters is-open' : 'card appr-filters'} aria-label="فلتر القيود">
        <label className="field">
          كلمة في البيان
          <input value={filter.text} onChange={(e) => setF({ text: e.target.value })} placeholder="مثلًا: نقاشة" />
        </label>
        <label className="field">
          سجّله
          <select value={filter.who} onChange={(e) => setF({ who: e.target.value })}>
            <option value="">الكل</option>
            {names.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          البنك
          <select value={filter.bank} onChange={(e) => setF({ bank: e.target.value })}>
            <option value="">الكل</option>
            {banks.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          المشروع
          <select value={filter.project} onChange={(e) => setF({ project: e.target.value })}>
            <option value="">كل المشاريع</option>
            {projects.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          صاحب العهدة
          <select value={filter.holder} onChange={(e) => setF({ holder: e.target.value })}>
            <option value="">الكل</option>
            {holders.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          المصدر
          <select value={filter.source} onChange={(e) => setF({ source: e.target.value as ApprovalFilter['source'] })}>
            <option value="">بنك + عهدة</option>
            <option value="bank">بنك</option>
            <option value="advance">عهدة</option>
          </select>
        </label>
        <label className="field">
          يوم القيد
          <input type="date" value={filter.day} onChange={(e) => setF({ day: e.target.value })} />
        </label>
        <label className="field">
          المبلغ من
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={filter.min}
            onChange={(e) => setF({ min: e.target.value })}
          />
        </label>
        <label className="field">
          المبلغ إلى
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={filter.max}
            onChange={(e) => setF({ max: e.target.value })}
          />
        </label>
        {isFiltering(filter) && (
          <button type="button" className="btn btn-ghost appr-filters-clear" onClick={() => onChange(NO_FILTER)}>
            مسح الفلتر
          </button>
        )}
      </section>
    </>
  )
}

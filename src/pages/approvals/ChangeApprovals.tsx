import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { decideChange, type ChangeData, type ChangeRequest } from '../../lib/approvals/changes'
import { notifyApprovalsChanged } from '../../lib/core/events'
import { dateText, money, timeText } from '../../lib/core/format'
import { fetchBankNames, fetchContractorNames } from '../../lib/core/lookups'
import { fetchSummaries } from '../../lib/projects/projects'
import { useAsync } from '../../lib/core/useAsync'
import { useSubmitGuard } from '../../lib/core/useSubmitGuard'

type Props = { rows: ChangeRequest[]; onChanged: () => void }

const TITLE = {
  entry: { add: 'طلب قيد', edit: 'طلب تعديل قيد', delete: 'طلب مسح قيد' },
  return: { add: 'طلب تسجيل مرتجع', edit: 'طلب تعديل مرتجع', delete: 'طلب مسح مرتجع' },
} as const

const FIELDS: [keyof ChangeData, string][] = [
  ['amount', 'المبلغ'],
  ['entry_date', 'التاريخ'],
  ['returned_on', 'التاريخ'],
  ['project_id', 'المشروع'],
  ['kind', 'النوع'],
  ['category', 'البند'],
  ['item', 'البيان'],
  ['contractor_id', 'المقاول'],
  ['bank_id', 'البنك'],
  ['notes', 'ملاحظات'],
]

type Line = { label: string; value?: string; was?: string; now?: string }

const ALWAYS: (keyof ChangeData)[] = ['project_id', 'bank_id']

/** Edits and deletions of approved entries, and custody returns, that wait for the admin. */
export default function ChangeApprovals({ rows, onChanged }: Props) {
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const projects = useAsync(fetchSummaries)
  const contractors = useAsync(fetchContractorNames)
  const banks = useAsync(fetchBankNames)

  const nameIn = (list: { id?: string; name: string }[] | null | undefined, id: unknown) =>
    list?.find((x) => x.id === id)?.name ?? '—'

  function show(key: keyof ChangeData, d: ChangeData) {
    const v = d[key]
    if (v === null || v === undefined || v === '') return '—'
    if (key === 'amount') return `${money(Number(v))} ج.م`
    if (key === 'entry_date' || key === 'returned_on') return dateText(String(v))
    if (key === 'project_id') return nameIn(projects.data, v)
    if (key === 'contractor_id') return nameIn(contractors.data, v)
    if (key === 'bank_id') return nameIn(banks.data, v)
    if (key === 'kind') return v === 'income' ? 'وارد' : 'مصروف'
    return String(v)
  }

  /** project and bank always show; an edit shows what it was and what it became */
  function lines(r: ChangeRequest): Line[] {
    const before = r.old_data ?? {}
    const after = r.new_data ?? {}
    const base = r.action === 'add' ? after : before
    const order = [...FIELDS].sort(([a], [b]) => (ALWAYS.includes(b) ? 1 : 0) - (ALWAYS.includes(a) ? 1 : 0))
    return order.flatMap(([k, label]): Line[] => {
      if (r.action === 'edit' && k in after && before[k] !== after[k]) {
        return [{ label, was: show(k, before), now: show(k, after) }]
      }
      if (ALWAYS.includes(k)) return [{ label, value: show(k, { ...before, ...after }) }]
      if (r.action === 'edit') return []
      return base[k] !== null && base[k] !== undefined ? [{ label, value: show(k, base) }] : []
    })
  }

  function act(id: string, approve: boolean, why?: string) {
    return guard(async () => {
      setBusy(true)
      setError(null)
      const r = await decideChange(id, approve, why)
      setBusy(false)
      setRejecting(null)
      setReason('')
      if (r.failed) setError('ما اتنفّذش، جرّب تاني')
      else if (!r.done) setError('البيانات اتغيّرت بعد الطلب، فالطلب اتلغى وماتنفّذش حاجة')
      notifyApprovalsChanged()
      onChanged()
    })
  }

  if (rows.length === 0 && !error) return null
  return (
    <section aria-label="طلبات التعديل والمسح">
      <h2 className="section-title">طلبات تعديل ومسح ({rows.length})</h2>
      {error && <p className="msg msg-error">{error}</p>}
      <div className="appr-list">
        {rows.map((r) => {
          const name = r.target === 'entry' ? `قيد ${r.old_data?.seq ?? ''}` : (r.advance?.holder_name ?? 'عهدة')
          return (
            <article className="appr-card" key={r.id}>
              <div className="appr-main">
                <div className="appr-tags">
                  <span className="chip chip-neutral">{TITLE[r.target][r.action]}</span>
                  <span className="muted small">{timeText(r.created_at)}</span>
                </div>
                <h2 className="appr-title">{name}</h2>
                <dl className="appr-meta">
                  {lines(r).map((l) =>
                    l.was !== undefined ? (
                      <div key={l.label} className="appr-diff">
                        <dt>{l.label}</dt>
                        <dd>
                          <span className="appr-was">كانت: {l.was}</span>
                          <span className="appr-now">بقت: {l.now}</span>
                        </dd>
                      </div>
                    ) : (
                      <div key={l.label}>
                        <dt>{l.label}</dt>
                        <dd>{l.value}</dd>
                      </div>
                    ),
                  )}
                  {r.reason && (
                    <div>
                      <dt>سبب الطلب</dt>
                      <dd>{r.reason}</dd>
                    </div>
                  )}
                  <div>
                    <dt>طلبه</dt>
                    <dd>{r.creator?.full_name ?? '—'}</dd>
                  </div>
                </dl>
              </div>
              <div className="appr-side">
                <div className="appr-actions">
                  <button
                    className="btn btn-icon"
                    disabled={busy}
                    onClick={() => void act(r.id, true)}
                    aria-label={`موافقة على طلب ${name}`}
                  >
                    <Check size={17} aria-hidden="true" />
                    موافقة
                  </button>
                  <button
                    className="btn btn-ghost btn-icon"
                    disabled={busy}
                    onClick={() => {
                      setRejecting(r.id)
                      setReason('')
                    }}
                    aria-label={`رفض طلب ${name}`}
                  >
                    <X size={17} aria-hidden="true" />
                    رفض
                  </button>
                </div>
                {rejecting === r.id && (
                  <form
                    className="appr-reject"
                    onSubmit={(ev) => {
                      ev.preventDefault()
                      if (reason.trim().length >= 2) void act(r.id, false, reason)
                    }}
                  >
                    <input
                      value={reason}
                      onChange={(ev) => setReason(ev.target.value)}
                      placeholder="سبب الرفض (هيظهر لصاحب الطلب)"
                      aria-label="سبب رفض الطلب"
                      autoFocus
                      required
                    />
                    <button className="btn btn-danger" disabled={busy || reason.trim().length < 2}>
                      تأكيد الرفض
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setRejecting(null)}>
                      إلغاء
                    </button>
                  </form>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}

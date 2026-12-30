import { useCallback, useMemo, useState } from 'react'
import PageHead from '../../components/PageHead'
import { Check } from 'lucide-react'
import Segmented from '../../components/Segmented'
import {
  NO_FILTER,
  decide,
  fetchByStatus,
  fetchInstallmentsByStatus,
  filterChanges,
  filterEntries,
  filterInstallments,
  isFiltering,
  summarize,
  type ApprovalFilter,
  type PendingEntry,
  type PendingInstallment,
} from '../../lib/approvals/approvals'
import { notifyApprovalsChanged } from '../../lib/core/events'
import { money, timeText, todayISO } from '../../lib/core/format'
import ApprovalFilters from './ApprovalFilters'
import EntryApprovalCard from './EntryApprovalCard'
import InstallmentApprovals from './InstallmentApprovals'
import ChangeApprovals from './ChangeApprovals'
import { fetchChangeRequests, type ChangeRequest } from '../../lib/approvals/changes'
import ApprovalsReport from './ApprovalsReport'
import DeletedList from './DeletedList'
import { useAuth } from '../../auth/AuthProvider'
import { useAsync } from '../../lib/core/useAsync'
import { useSubmitGuard } from '../../lib/core/useSubmitGuard'
import { fetchBankNames, fetchProjectNames } from '../../lib/core/lookups'
import EntryDialog from '../../components/EntryDialog'
import { enteredByOf } from '../../lib/entries/enteredBy'
import { type DecisionStatus } from '../../lib/core/status'
import { showToast } from '../../lib/core/toast'
import { approvedText, useJustApproved } from './justApproved'

const TABS = [
  { value: 'pending', label: 'مستنية الموافقة' },
  { value: 'rejected', label: 'المرفوضة' },
  { value: 'decided', label: 'قرارات اليوم' },
  { value: 'deleted', label: 'المحذوفة' },
] as const

export default function Approvals() {
  const [tab, setTab] = useState<(typeof TABS)[number]['value']>('pending')
  const { isAdmin, profile } = useAuth()
  const tabs = isAdmin ? TABS : TABS.filter((t) => t.value !== 'deleted')
  const other = tab === 'decided' || tab === 'deleted'
  const list = useAsync<PendingEntry[]>(
    useCallback(
      () =>
        tab === 'decided' || tab === 'deleted'
          ? Promise.resolve({ data: [] as PendingEntry[], error: null })
          : fetchByStatus(tab),
      [tab],
    ),
  )
  const payments = useAsync<PendingInstallment[]>(
    useCallback(
      () =>
        tab === 'decided' || tab === 'deleted'
          ? Promise.resolve({ data: [] as PendingInstallment[], error: null })
          : fetchInstallmentsByStatus(tab),
      [tab],
    ),
  )
  const paymentRows = payments.data ?? []
  const changes = useAsync<ChangeRequest[]>(
    useCallback(
      () => (tab === 'pending' ? fetchChangeRequests() : Promise.resolve({ data: [] as ChangeRequest[], error: null })),
      [tab],
    ),
  )
  const changeRows = changes.data ?? []
  const [day, setDay] = useState(todayISO)
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()
  // the entry being rejected (its reason is typed first; the user sees the reason next to the entry)
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  // the entry being edited before a decision (the edit asks for a reason and stays in the entry history)
  const [editing, setEditing] = useState<PendingEntry | null>(null)
  const just = useJustApproved()
  const all = useMemo(() => (list.data ?? []).filter((e) => !just.has(e)), [list.data, just])
  const [filter, setFilter] = useState<ApprovalFilter>(NO_FILTER)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const rows = useMemo(() => filterEntries(all, filter), [all, filter])
  const filtering = isFiltering(filter)
  // what waits, plus the cards approved a moment ago still in their places
  const cards = just.merge(rows)
  // only what is on screen can be chosen: an entry hidden by a filter is never approved by mistake
  const chosen = rows.filter((r) => picked.has(r.id))
  const bankList = useAsync(fetchBankNames).data
  const projectList = useAsync(fetchProjectNames).data
  const bankName = (id?: string | null) => bankList?.find((b) => b.id === id)?.name
  const projectName = (id?: string | null) => projectList?.find((p) => p.id === id)?.name
  // one filter for the three sections, and its lists offer what any of them holds
  const shownPayments = filterInstallments(paymentRows, filter)
  const shownChanges = filterChanges(changeRows, filter, { bank: bankName, project: projectName })
  const choices = (list: (string | null | undefined)[]) =>
    [...new Set(list.filter((n): n is string => Boolean(n)))].sort((a, b) => a.localeCompare(b, 'ar'))
  const changeData = changeRows.flatMap((r) => [r.old_data, r.new_data])
  const names = choices([
    ...all.map(enteredByOf),
    ...paymentRows.map((p) => p.creator?.full_name),
    ...changeRows.map((r) => r.creator?.full_name),
  ])
  const projects = choices([...all.map((r) => r.project?.name), ...changeData.map((d) => projectName(d?.project_id))])
  const banks = choices([
    ...all.map((r) => r.bank?.name),
    ...paymentRows.map((p) => p.bank?.name),
    ...changeData.map((d) => bankName(d?.bank_id)),
  ])
  const holders = choices([...all, ...paymentRows, ...changeRows].map((r) => r.advance?.holder_name))
  const anyRows = all.length + paymentRows.length + changeRows.length > 0
  const nothingShown = rows.length + shownPayments.length + shownChanges.length === 0
  const stats = useMemo(() => summarize(rows), [rows])
  const toggle = (id: string) =>
    setPicked((s) => {
      const next = new Set(s)
      if (!next.delete(id)) next.add(id)
      return next
    })

  function act(items: PendingEntry[], status: DecisionStatus, why?: string) {
    return guard(() => actNow(items, status, why))
  }

  async function actNow(items: PendingEntry[], status: DecisionStatus, why?: string) {
    setBusy(true)
    const r = await decide(
      items.map((i) => ({ id: i.id, rev: i.rev })),
      status,
      why,
    )
    setBusy(false)
    setPicked(new Set())
    setRejecting(null)
    setReason('')
    if (status === 'approved' && r.done > 0) {
      showToast('approved', approvedText(items, r.done))
      // some did not go through: the reloaded list tells which, so no card is marked
      if (r.done === items.length)
        just.add(items, rows, `${profile?.full_name ?? ''} ${timeText(new Date().toISOString())}`)
    }
    if (r.failed) showToast('error', 'ما اتنفّذش، جرّب تاني')
    else if (r.skipped > 0)
      showToast('error', `${r.skipped} قيد اتغيّر من حد تاني من وقت ما فتحت الصفحة، اتحدّثت القايمة، راجعه وبعدين وافق`)
    if (r.done > 0) notifyApprovalsChanged()
    list.reload()
  }

  return (
    <div className="page-stack">
      <PageHead
        title="الموافقات"
        actions={
          !other &&
          (chosen.length > 0 || (tab === 'pending' && rows.length > 1)) && (
            <button
              className="btn btn-icon"
              disabled={busy}
              onClick={() => void act(chosen.length ? chosen : rows, 'approved')}
            >
              <Check size={18} aria-hidden="true" />
              {chosen.length
                ? `موافقة على المحدد (${chosen.length})`
                : filtering
                  ? `موافقة على المعروض (${rows.length})`
                  : `موافقة على الكل (${rows.length})`}
            </button>
          )
        }
      />

      <div className="toolbar">
        <Segmented
          label="الحالة"
          value={tab}
          options={tabs}
          onChange={(t) => {
            setTab(t)
            setPicked(new Set())
          }}
        />
        {tab === 'deleted' ? null : tab === 'decided' ? (
          <label className="field toolbar-note">
            اليوم
            <input
              type="date"
              value={day}
              max={todayISO()}
              onChange={(e) => e.target.value && setDay(e.target.value)}
            />
          </label>
        ) : (
          <span className="toolbar-note muted small">
            {filtering ? `${rows.length} من ${all.length}` : rows.length} قيد
          </span>
        )}
      </div>

      {tab === 'deleted' && <DeletedList />}
      {tab === 'decided' && <ApprovalsReport key={day} day={day} />}

      {!other && list.failed && <p className="msg msg-error">مقدرناش نحمّل الموافقات، جرّب تاني</p>}
      {!other && list.loading && !list.data && <p className="muted">جارٍ التحميل...</p>}
      {!other &&
        list.data &&
        payments.data &&
        all.length === 0 &&
        cards.length === 0 &&
        paymentRows.length + changeRows.length === 0 && (
          <div className="card empty">{tab === 'pending' ? 'مفيش حاجة مستنية موافقة.' : 'مفيش قيود مرفوضة.'}</div>
        )}

      {tab === 'pending' && all.length > 0 && (
        <section className="appr-stats" aria-label="ملخص الموافقات">
          <div className="appr-stat is-main">
            <small>{filtering ? 'المعروض بعد الفلتر' : 'مستنية الموافقة'}</small>
            <b>{stats.count} قيد</b>
          </div>
          <div className="appr-stat">
            <small>إجمالي المبالغ</small>
            <b>{money(stats.total)} ج.م</b>
          </div>
          <div className="appr-stat">
            <small>من العهد</small>
            <b>
              {stats.advCount} قيد · {money(stats.advTotal)}
            </b>
          </div>
          <div className="appr-stat">
            <small>من البنك</small>
            <b>
              {stats.bankCount} قيد · {money(stats.bankTotal)}
            </b>
          </div>
        </section>
      )}

      {!other && (anyRows || filtering) && (
        <ApprovalFilters
          filter={filter}
          onChange={setFilter}
          names={names}
          banks={banks}
          projects={projects}
          holders={holders}
        />
      )}

      {!other && anyRows && nothingShown && <div className="card empty">مفيش حاجة بالفلتر ده.</div>}

      {!other && rows.length > 0 && (
        <label className="check appr-pick-all">
          <input
            type="checkbox"
            checked={chosen.length === rows.length}
            onChange={(e) => setPicked(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())}
          />
          تحديد كل المعروض ({rows.length})
        </label>
      )}

      {!other && cards.length > 0 && (
        <div className="appr-list">
          {cards.map((e) => (
            <EntryApprovalCard
              key={e.id}
              entry={e}
              picked={picked.has(e.id)}
              approvedBy={just.by(e.id)}
              busy={busy}
              canReject={tab === 'pending'}
              rejecting={rejecting === e.id}
              reason={reason}
              onToggle={() => toggle(e.id)}
              onApprove={() => void act([e], 'approved')}
              onEdit={() => setEditing(e)}
              onStartReject={() => {
                setRejecting(e.id)
                setReason('')
              }}
              onCancelReject={() => setRejecting(null)}
              onReason={setReason}
              onConfirmReject={() => void act([e], 'rejected', reason)}
            />
          ))}
        </div>
      )}

      {tab === 'pending' && (
        <ChangeApprovals
          rows={shownChanges}
          onChanged={() => {
            changes.reload()
            list.reload()
          }}
        />
      )}

      {!other && <InstallmentApprovals rows={shownPayments} onChanged={payments.reload} />}

      {editing && (
        <EntryDialog
          projectId={editing.project_id}
          projectName={editing.project?.name ?? ''}
          entry={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            list.reload()
            notifyApprovalsChanged()
          }}
        />
      )}
    </div>
  )
}

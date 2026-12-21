import { useCallback, useState } from 'react'
import PageHead from '../../components/PageHead'
import Stats from '../../components/Stats'
import Segmented from '../../components/Segmented'
import { ArrowLeftRight, FileText, Pencil } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import {
  advanceBalance,
  cancelAdvanceTransfer,
  setAdvanceStatus,
  type AdvanceReturn,
  type Installment,
} from '../../lib/advances/advances'
import { pickableProjects, type ProjectSummary } from '../../lib/projects/projects'
import { type Entry } from '../../lib/entries/entryTypes'
import { fetchMyProjectAccess, type MyProjectAccess } from '../../lib/users/users'
import { useAdvanceData } from '../../lib/advances/useAdvanceData'
import { useAsync } from '../../lib/core/useAsync'
import { fetchSummaries } from '../../lib/projects/projects'
import EntryDialog from '../../components/EntryDialog'
import AdvanceEntriesPanel from './AdvanceEntriesPanel'
import InstallmentsPanel from './InstallmentsPanel'
import ReturnsPanel from './ReturnsPanel'
import AdvanceChip from './AdvanceChip'
import AdvanceDialog from './AdvanceDialog'
import MoneyDialog from './MoneyDialog'
import TransferDialog from './TransferDialog'
import { STATUS } from '../../lib/core/status'
import { money } from '../../lib/core/format'

type Money = { kind: 'installment' | 'return'; row?: Installment | AdvanceReturn }

/** One list at a time: the approved expenses, those still waiting for approval, what was handed over, what came back. */
const TABS = ['approved', 'pending', 'removed', 'installments', 'returns'] as const

export default function AdvanceDetail({ id }: { id: string }) {
  const { can, isStaff, isAdmin, canTouch, profile } = useAuth()
  const canEdit = can('advances', 'edit')
  const { advance, installments, returns, entries, loading, failed, reload } = useAdvanceData(id)
  const projects = useAsync(fetchSummaries)
  const uid = profile?.id ?? ''
  const fetchMine = useCallback(() => fetchMyProjectAccess(uid), [uid])
  const myProjects = useAsync<MyProjectAccess>(fetchMine)
  /** a plain user records only on his project types, and on the projects picked for him (none picked = all of them) */
  const allowed = (list: ProjectSummary[], keepId?: string | null) => {
    const mine = profile?.role === 'user' ? myProjects.data : null
    return pickableProjects(list, keepId).filter(
      (p) =>
        p.id === keepId ||
        !mine ||
        ((!mine.types.length || mine.types.includes(p.type)) && (!mine.ids.length || mine.ids.includes(p.id))),
    )
  }
  const [money_, setMoney] = useState<Money | null>(null)
  const [spending, setSpending] = useState<'expense' | 'refund' | null>(null)
  const [editingEntry, setEditingEntry] = useState<Entry | null>(null)
  const [editing, setEditing] = useState(false)
  const [transferring, setTransferring] = useState(false)
  const [tab, setTab] = useState<(typeof TABS)[number]>('approved')

  if (loading) return <p className="muted">جارٍ التحميل...</p>
  if (failed) return <p className="msg msg-error">مقدرناش نحمّل العهدة، جرّب تاني</p>
  if (!advance) {
    return (
      <div className="page-stack">
        <h1 className="page-title">العهدة مش موجودة</h1>
        <a className="btn btn-ghost" href="#/advances">
          رجوع للعهد
        </a>
      </div>
    )
  }

  const balance = advanceBalance(advance)
  // a rejected expense goes back to its holder, so it waits with the pending ones until he fixes or deletes it
  const approved = (entries ?? []).filter((e) => e.status === STATUS.approved)
  const waiting = (entries ?? []).filter((e) => e.status === STATUS.pending || e.status === STATUS.rejected)
  const removed = (entries ?? []).filter((e) => e.status === STATUS.deleted)
  // only what is really waiting for the admin: a rejected one is back with its holder
  const waitingTotal = waiting.filter((e) => e.status === STATUS.pending).reduce((sum, e) => sum + e.amount, 0)
  const waitingSum = waitingTotal > 0 ? ` · ${money(waitingTotal)} ج.م` : ''
  const current = tab === 'removed' && removed.length === 0 ? 'approved' : tab

  async function toggleStatus() {
    if (!advance) return
    const { error } = await setAdvanceStatus(id, advance.status === 'open' ? 'closed' : 'open')
    if (!error) reload()
  }

  async function cancelTransfer(transferId: string) {
    const { error } = await cancelAdvanceTransfer(transferId)
    if (!error) reload()
  }

  return (
    <div className="page-stack">
      <PageHead
        title={advance.holder_name}
        parent={{ label: 'العهد', href: '#/advances' }}
        chips={<AdvanceChip status={advance.status} />}
        note={advance.notes}
        actions={
          <>
            <a className="btn btn-ghost btn-icon" href={`#/advances/${id}/report`}>
              <FileText size={18} aria-hidden="true" />
              كشف / طباعة
            </a>
            {isStaff && (
              <>
                <button className="btn btn-ghost btn-icon" onClick={() => setEditing(true)}>
                  <Pencil size={18} aria-hidden="true" />
                  تعديل
                </button>
                {isAdmin && (
                  <button className="btn btn-ghost btn-icon" onClick={() => setTransferring(true)}>
                    <ArrowLeftRight size={18} aria-hidden="true" />
                    تحويل لعهدة تانية
                  </button>
                )}
                <button className="btn btn-ghost" onClick={() => void toggleStatus()}>
                  {advance.status === 'open' ? 'قفل العهدة' : 'إعادة فتح'}
                </button>
              </>
            )}
          </>
        }
      />

      <Stats
        items={[
          { label: 'المستلم', value: advance.given },
          { label: 'المصروف', value: advance.spent, tone: 'err' },
          { label: 'المرتجع', value: advance.returned },
          { label: 'الرصيد', value: balance, tone: balance >= 0 ? 'ok' : 'err' },
        ]}
      />

      <div className="toolbar">
        <Segmented
          label="أقسام العهدة"
          value={current}
          options={[
            { value: 'approved', label: `مصروفات معتمدة · ${approved.length}`, tone: 'ok' as const },
            { value: 'pending', label: `تحت الموافقة · ${waiting.length}${waitingSum}`, tone: 'warn' as const },
            ...(removed.length > 0 ? [{ value: 'removed' as const, label: `محذوفة · ${removed.length}` }] : []),
            { value: 'installments', label: `الدفعات · ${installments?.length ?? 0}`, tone: 'blue' as const },
            { value: 'returns', label: `المرتجعات · ${returns?.length ?? 0}`, tone: 'blue' as const },
          ]}
          onChange={setTab}
        />
      </div>

      {current === 'approved' && (
        <AdvanceEntriesPanel
          key="approved"
          entries={approved}
          title="المصروفات المعتمدة"
          empty="مفيش مصروفات معتمدة من العهدة لسه."
          canEdit={canEdit}
          canTouch={canTouch}
          onSpend={() => setSpending('expense')}
          onRefund={() => setSpending('refund')}
          onEdit={setEditingEntry}
        />
      )}

      {current === 'pending' && (
        <AdvanceEntriesPanel
          key="pending"
          entries={waiting}
          title={`مصروفات تحت الموافقة${waitingTotal > 0 ? ` · إجمالي ${money(waitingTotal)} ج.م` : ''}`}
          empty="مفيش مصروفات مستنية الموافقة."
          canEdit={canEdit}
          canTouch={canTouch}
          onSpend={() => setSpending('expense')}
          onRefund={() => setSpending('refund')}
          onEdit={setEditingEntry}
        />
      )}

      {current === 'removed' && (
        <AdvanceEntriesPanel
          key="removed"
          entries={removed}
          title="مصروفات محذوفة"
          empty="مفيش مصروفات محذوفة."
          canEdit={false}
          canTouch={canTouch}
          onSpend={() => setSpending('expense')}
          onRefund={() => setSpending('refund')}
          onEdit={setEditingEntry}
        />
      )}

      {current === 'installments' && (
        <InstallmentsPanel
          installments={installments}
          isStaff={isStaff}
          isAdmin={isAdmin}
          onCancelTransfer={(tid) => void cancelTransfer(tid)}
          onAdd={() => setMoney({ kind: 'installment' })}
          onEdit={(row) => setMoney({ kind: 'installment', row })}
        />
      )}

      {current === 'returns' && (
        <ReturnsPanel
          returns={returns}
          isStaff={isStaff}
          isAdmin={isAdmin}
          onCancelTransfer={(tid) => void cancelTransfer(tid)}
          onAdd={() => setMoney({ kind: 'return' })}
          onEdit={(row) => setMoney({ kind: 'return', row })}
        />
      )}

      {transferring && (
        <TransferDialog
          fromId={id}
          fromName={advance.holder_name}
          fromBalance={balance}
          onClose={() => setTransferring(false)}
          onSaved={reload}
        />
      )}

      {money_ && (
        <MoneyDialog
          advanceId={id}
          holder={advance.holder_name}
          kind={money_.kind}
          row={
            money_.row
              ? {
                  id: money_.row.id,
                  amount: money_.row.amount,
                  date: 'paid_on' in money_.row ? money_.row.paid_on : money_.row.returned_on,
                  notes: 'notes' in money_.row ? money_.row.notes : null,
                  bankId: 'bank_id' in money_.row ? money_.row.bank_id : null,
                }
              : undefined
          }
          onClose={() => setMoney(null)}
          onSaved={reload}
        />
      )}
      {spending && projects.data && (
        <EntryDialog
          projectId=""
          projectName={advance.holder_name}
          projects={allowed(projects.data)}
          advanceId={id}
          refund={spending === 'refund'}
          onClose={() => setSpending(null)}
          onSaved={reload}
        />
      )}
      {editingEntry && projects.data && (
        <EntryDialog
          projectId={editingEntry.project_id ?? ''}
          projectName={advance.holder_name}
          projects={allowed(projects.data, editingEntry.project_id)}
          entry={editingEntry}
          onClose={() => setEditingEntry(null)}
          onSaved={reload}
        />
      )}
      {editing && <AdvanceDialog advance={advance} onClose={() => setEditing(false)} onSaved={reload} />}
    </div>
  )
}

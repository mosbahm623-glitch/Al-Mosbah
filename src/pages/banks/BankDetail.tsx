import { useCallback, useMemo, useState } from 'react'
import PageHead from '../../components/PageHead'
import Stats from '../../components/Stats'
import { ArrowLeftRight, Pencil, Trash2 } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import {
  bankBalance,
  byProject,
  deleteBankTransfer,
  movementSign,
  fetchBankMovements,
  fetchBankSummaries,
  type BankMovement,
  type BankSummary,
} from '../../lib/banks/banks'
import { dateText, money } from '../../lib/core/format'
import { useAsync } from '../../lib/core/useAsync'
import BankDialog from './BankDialog'
import TransferDialog from './TransferDialog'

export default function BankDetail({ id }: { id: string }) {
  const { can } = useAuth()
  const canEdit = can('banks', 'edit')
  const summaries = useAsync<BankSummary[]>(fetchBankSummaries)
  const movements = useAsync<BankMovement[]>(useCallback(() => fetchBankMovements(id), [id]))
  const [editing, setEditing] = useState(false)
  const [transferring, setTransferring] = useState(false)
  const bank = summaries.data?.find((b) => b.id === id)
  const rows = movements.data

  // running balance, oldest first
  const withBalance = useMemo(() => {
    const out: { m: BankMovement; run: number }[] = []
    for (const m of rows ?? []) {
      const prev = out.length ? out[out.length - 1].run : (bank?.opening_balance ?? 0)
      out.push({ m, run: prev + movementSign(m) * m.amount })
    }
    return out
  }, [rows, bank?.opening_balance])
  const projects = useMemo(() => byProject(rows ?? []), [rows])

  if ((summaries.loading && !summaries.data) || (movements.loading && !movements.data))
    return <p className="muted">جارٍ التحميل...</p>
  if (summaries.failed || movements.failed) return <p className="msg msg-error">مقدرناش نحمّل البنك، جرّب تاني</p>
  if (!bank) {
    return (
      <div className="page-stack">
        <h1 className="page-title">البنك مش موجود</h1>
        <a className="btn btn-ghost" href="#/banks">
          رجوع للبنوك
        </a>
      </div>
    )
  }

  const balance = bankBalance(bank)
  const reload = () => {
    summaries.reload()
    movements.reload()
  }
  const removeTransfer = async (m: BankMovement) => {
    if (!window.confirm(`تمسح التحويل ده (${money(m.amount)})؟ رصيد البنكين هيرجع زي ما كان.`)) return
    const { error } = await deleteBankTransfer(m.id)
    if (error) return window.alert('ما اتمسحش، جرّب تاني')
    reload()
  }

  return (
    <div className="page-stack">
      <PageHead
        title={bank.name}
        parent={{ label: 'البنوك', href: '#/banks' }}
        actions={
          canEdit && (
            <>
              {(summaries.data?.length ?? 0) > 1 && (
                <button className="btn btn-ghost btn-icon" onClick={() => setTransferring(true)}>
                  <ArrowLeftRight size={18} aria-hidden="true" />
                  تحويل
                </button>
              )}
              <button className="btn btn-ghost btn-icon" onClick={() => setEditing(true)}>
                <Pencil size={18} aria-hidden="true" />
                تعديل
              </button>
            </>
          )
        }
      />

      <Stats
        items={[
          { label: 'الرصيد الافتتاحي', value: bank.opening_balance },
          { label: 'الوارد', value: bank.income + bank.transfers_in, tone: 'ok' },
          { label: 'المصروف', value: bank.expenses + bank.transfers_out, tone: 'err' },
          { label: 'الرصيد الحالي', value: balance, tone: balance >= 0 ? 'ok' : 'err' },
        ]}
      />

      <section className="panel">
        <div className="panel-head">
          <h2 className="section-title">حسب المشروع</h2>
        </div>
        {projects.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>المشروع</th>
                  <th>وارد</th>
                  <th>مصروف</th>
                  <th>الصافي</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((p) => (
                  <tr key={p.id}>
                    <td className="strong">
                      {p.id ? (
                        <a className="row-link" href={`#/projects/${p.id}`}>
                          {p.name}
                        </a>
                      ) : (
                        p.name
                      )}
                    </td>
                    <td className="num tone-text-ok">{money(p.income)}</td>
                    <td className="num tone-text-err">{money(p.expenses)}</td>
                    <td className="num strong">{money(p.income - p.expenses)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty muted">مفيش حركات على البنك ده لسه.</p>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2 className="section-title">الحركات</h2>
        </div>
        {withBalance.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th className="sm-hide">رقم القيد</th>
                  <th className="sm-hide">التاريخ</th>
                  <th className="sm-hide">المشروع</th>
                  <th className="sm-hide">البند</th>
                  <th>البيان</th>
                  <th className="sm-hide">المقاول</th>
                  <th>وارد</th>
                  <th>مصروف</th>
                  <th>الرصيد</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={8} className="muted sm-hide">
                    رصيد افتتاحي
                  </td>
                  <td colSpan={3} className="muted sm-only">
                    رصيد افتتاحي
                  </td>
                  <td className="num strong">{money(bank.opening_balance)}</td>
                </tr>
                {withBalance.map(({ m, run }) => (
                  <tr key={m.id}>
                    <td className="strong num sm-hide">{m.seq ? `#${m.seq}` : ''}</td>
                    <td className="num muted sm-hide">{dateText(m.entry_date)}</td>
                    <td className="sm-hide">{m.project_name}</td>
                    <td className="sm-hide">{m.category}</td>
                    <td>
                      {m.item}
                      <span className="sub-line">{dateText(m.entry_date)}</span>
                      <span className="sub">
                        {m.seq ? `#${m.seq} · ` : ''}
                        {dateText(m.entry_date)}
                      </span>
                      <span className="sub">
                        {[m.category, m.project_name, m.contractor].filter(Boolean).join(' · ')}
                      </span>
                    </td>
                    <td className="muted sm-hide">{m.contractor}</td>
                    <td className="num tone-text-ok">{movementSign(m) > 0 ? money(m.amount) : ''}</td>
                    <td className="num tone-text-err">{movementSign(m) < 0 ? money(m.amount) : ''}</td>
                    <td className="num strong">
                      {money(run)}
                      {canEdit && (m.kind === 'transfer_in' || m.kind === 'transfer_out') && (
                        <button
                          className="btn btn-ghost btn-icon"
                          aria-label="مسح التحويل"
                          onClick={() => void removeTransfer(m)}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty muted">مفيش حركات.</p>
        )}
      </section>

      {transferring && (
        <TransferDialog
          banks={summaries.data ?? []}
          fromId={id}
          onClose={() => setTransferring(false)}
          onSaved={reload}
        />
      )}
      {editing && <BankDialog bank={bank} onClose={() => setEditing(false)} onSaved={reload} />}
    </div>
  )
}

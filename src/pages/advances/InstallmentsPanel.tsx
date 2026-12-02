import { Pencil, Plus } from 'lucide-react'
import StatusChip, { RejectReason } from '../../components/StatusChip'
import type { Installment } from '../../lib/advances/advances'
import { dateText, money, timeText } from '../../lib/core/format'
import { STATUS } from '../../lib/core/status'

type Props = {
  installments: Installment[] | null | undefined
  /** admin or owner: may record payments (the owner's wait for the admin) */
  isStaff: boolean
  /** only the admin may change a payment that is already approved */
  isAdmin: boolean
  /** removes both sides of a transfer between custodies */
  onCancelTransfer: (transferId: string) => void
  onAdd: () => void
  onEdit: (row: Installment) => void
}

/** The money handed to the holder, each payment with its approval status. */
export default function InstallmentsPanel({ installments, isStaff, isAdmin, onCancelTransfer, onAdd, onEdit }: Props) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="section-title">الدفعات</h2>
        {isStaff && (
          <button className="btn btn-icon" onClick={() => onAdd()}>
            <Plus size={18} aria-hidden="true" />
            دفعة جديدة
          </button>
        )}
      </div>
      {installments?.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>رقم الدفعة</th>
                <th>التاريخ</th>
                <th>المبلغ</th>
                <th>الحالة</th>
                {isStaff && (
                  <th>
                    <span className="sr-only">إجراءات</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {installments.map((i) => (
                <tr key={i.id}>
                  <td className="num strong">{i.pay_no ?? <span className="muted">—</span>}</td>
                  <td className="num muted">
                    {dateText(i.paid_on)}
                    <span className="sub">{timeText(i.created_at)}</span>
                  </td>
                  <td className="num strong">
                    {money(i.amount)}
                    {i.transfer_id && <span className="sub">تحويل من عهدة تانية</span>}
                  </td>
                  <td>
                    <StatusChip status={i.status} kind="payment" />
                    {i.status === STATUS.rejected && <RejectReason reason={i.reject_reason} prefix="السبب" />}
                  </td>
                  {isStaff && (
                    <td>
                      {i.transfer_id
                        ? isAdmin && (
                            <button className="btn btn-ghost" onClick={() => onCancelTransfer(i.transfer_id as string)}>
                              إلغاء التحويل
                            </button>
                          )
                        : (isAdmin || i.status !== STATUS.approved) && (
                            <button className="icon-btn" aria-label="تعديل الدفعة" onClick={() => onEdit(i)}>
                              <Pencil size={16} aria-hidden="true" />
                            </button>
                          )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty muted">مفيش دفعات لسه.</p>
      )}
    </section>
  )
}

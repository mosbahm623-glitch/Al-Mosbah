import { useState, type FormEvent } from 'react'
import { todayISO } from '../../lib/core/format'
import Dialog from '../../components/Dialog'
import FormActions from '../../components/FormActions'
import {
  deleteAdvanceMoney,
  fetchAdvanceSummaries,
  requestReturnChange,
  saveAdvanceMoney,
  type AdvanceSummary,
  type MoneyKind,
} from '../../lib/advances/advances'
import { useAsync } from '../../lib/core/useAsync'
import InstallmentBankField from '../../components/InstallmentBankField'
import { useInstallmentBanks } from '../../components/useInstallmentBanks'
import { useSubmitGuard } from '../../lib/core/useSubmitGuard'
import { useAuth } from '../../auth/AuthProvider'

type Row = { id: string; amount: number; date: string; notes?: string | null; bankId?: string | null }

type Props = {
  advanceId: string
  holder: string
  /** installments: money handed to the holder · returns: money the holder gave back */
  kind: MoneyKind
  row?: Row
  onClose: () => void
  onSaved: () => void
}

const CONFIG = {
  installment: {
    dateColumn: 'paid_on',
    add: 'دفعة جديدة',
    edit: 'تعديل الدفعة',
    notes: false,
  },
  return: { dateColumn: 'returned_on', add: 'رد عهدة', edit: 'تعديل المرتجع', notes: true },
} as const

const requestError = (message: string, fallback: string) =>
  message.includes('change already pending') ? 'فيه طلب على المرتجع ده مستني موافقة الأدمن' : fallback

export default function MoneyDialog({ advanceId, holder, kind, row, onClose, onSaved }: Props) {
  const cfg = CONFIG[kind]
  const { isAdmin } = useAuth()
  // a return from anyone but the admin is a request: nothing changes until he approves it
  const asRequest = kind === 'return' && !isAdmin
  const [sent, setSent] = useState(false)
  const [amount, setAmount] = useState(row ? String(row.amount) : '')
  const [date, setDate] = useState(() => row?.date ?? todayISO())
  const [notes, setNotes] = useState(row?.notes ?? '')
  // fixing a payment that went to the wrong person: the custody can be changed while editing
  const [target, setTarget] = useState(advanceId)
  const custodies = useAsync<AdvanceSummary[]>(fetchAdvanceSummaries)
  const holders = (custodies.data ?? []).filter((a) => a.status === 'open' || a.id === advanceId)
  const banks = useInstallmentBanks()
  const [pickedBank, setPickedBank] = useState<string | null>(null)
  // an installment shows the bank it was paid from (picked by name); an old one without a bank may stay without
  const bankName = pickedBank ?? banks.list.find((b) => b.id === row?.bankId)?.name ?? ''
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const guard = useSubmitGuard()
  const [confirmDelete, setConfirmDelete] = useState(false)

  function submit(e: FormEvent) {
    e.preventDefault()
    void guard(send)
  }

  async function send() {
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) return setError('المبلغ لازم يكون أكبر من صفر')
    const bankId = banks.idOf(bankName)
    if (kind === 'installment' && !bankId && !(row && !row.bankId)) return setError('اختار البنك')
    setSaving(true)
    setError(null)
    const values = {
      amount: value,
      [cfg.dateColumn]: date,
      ...(cfg.notes ? { notes: notes.trim() || null } : {}),
      ...(kind === 'installment' && bankId ? { bank_id: bankId } : {}),
      ...(kind === 'installment' && row && target !== advanceId ? { advance_id: target } : {}),
    }
    const { error: err } = asRequest
      ? await requestReturnChange(row ? 'edit' : 'add', advanceId, row?.id, {
          amount: value,
          returned_on: date,
          notes: notes.trim() || null,
        })
      : await saveAdvanceMoney(kind, advanceId, values, row?.id)
    setSaving(false)
    if (err) return setError(requestError(err.message, 'ما اتحفظش، جرّب تاني'))
    if (asRequest) return setSent(true)
    onSaved()
    onClose()
  }

  function remove() {
    void guard(removeNow)
  }

  async function removeNow() {
    if (!row) return
    if (!confirmDelete) return setConfirmDelete(true)
    setSaving(true)
    const { error: err } = asRequest
      ? await requestReturnChange('delete', advanceId, row.id)
      : await deleteAdvanceMoney(kind, row.id)
    setSaving(false)
    if (err) return setError(requestError(err.message, 'ما اتحذفش، جرّب تاني'))
    if (asRequest) return setSent(true)
    onSaved()
    onClose()
  }

  if (sent)
    return (
      <Dialog title="الطلب اتبعت" subtitle={holder} onClose={onClose}>
        <p className="msg msg-ok" role="status">
          مستني موافقة الأدمن، ومفيش حاجة هتتغيّر قبلها.
        </p>
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>
            تمام
          </button>
        </div>
      </Dialog>
    )

  return (
    <Dialog title={row ? cfg.edit : cfg.add} subtitle={holder} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="dialog-form">
        <div className="field-row">
          <label className="field">
            المبلغ (ج.م)
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" required autoFocus />
          </label>
          <label className="field">
            التاريخ
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
        </div>
        {kind === 'installment' && row && holders.length > 1 && (
          <label className="field">
            العهدة (صاحبها)
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              {holders.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.holder_name}
                </option>
              ))}
            </select>
          </label>
        )}
        {kind === 'installment' && (
          <InstallmentBankField value={bankName} onChange={setPickedBank} banks={banks.list} />
        )}
        {cfg.notes && (
          <label className="field">
            ملاحظات
            <input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        )}
        {error && <p className="msg msg-error">{error}</p>}
        <FormActions
          saving={saving}
          onClose={onClose}
          onDelete={row ? () => void remove() : undefined}
          confirmingDelete={confirmDelete}
        />
      </form>
    </Dialog>
  )
}

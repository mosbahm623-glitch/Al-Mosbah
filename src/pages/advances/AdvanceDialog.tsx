import { useEffect, useState, type FormEvent } from 'react'
import { todayISO } from '../../lib/core/format'
import Dialog from '../../components/Dialog'
import FormActions from '../../components/FormActions'
import {
  addInstallment,
  createAdvance,
  fetchAdvancePhone,
  updateAdvance,
  type AdvanceSummary,
} from '../../lib/advances/advances'
import InstallmentBankField from '../../components/InstallmentBankField'
import { useInstallmentBanks } from '../../components/useInstallmentBanks'

type Props = { advance?: AdvanceSummary; onClose: () => void; onSaved: () => void }

/** Create a custody (with an optional first installment) or edit its holder / project / notes. */
export default function AdvanceDialog({ advance, onClose, onSaved }: Props) {
  const [holder, setHolder] = useState(advance?.holder_name ?? '')
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState(advance?.notes ?? '')
  const [first, setFirst] = useState('')
  const banks = useInstallmentBanks()
  const [bankName, setBankName] = useState('')
  const [date, setDate] = useState(() => todayISO())
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!advance) return
    void fetchAdvancePhone(advance.id).then(({ data }) => setPhone(data?.holder_phone ?? ''))
  }, [advance])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const amount = Number(first || 0)
    // أرقام عربية → إنجليزية، وإزالة المسافات والشرطات
    const digits = phone.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[\s-]/g, '')
    if (digits && !/^01[0125]\d{8}$/.test(digits))
      return setError('رقم الواتساب لازم يكون موبايل مصري 11 رقم، زي 01012345678')
    if (!holder.trim()) return setError('اكتب اسم المستلم')
    if (!Number.isFinite(amount) || amount < 0) return setError('المبلغ لازم يكون رقم صحيح')
    const bankId = banks.idOf(bankName)
    if (!advance && amount > 0 && !bankId) return setError('اختار البنك')
    setSaving(true)
    setError(null)
    const row = { holder_name: holder.trim(), notes: notes.trim() || null, holder_phone: digits || null }
    if (advance) {
      const { error: err } = await updateAdvance(advance.id, row)
      setSaving(false)
      if (err) return setError('ما اتحفظش، جرّب تاني')
    } else {
      const { data, error: err } = await createAdvance(row)
      if (err || !data) {
        setSaving(false)
        return setError('العهدة ما اتحفظتش، جرّب تاني')
      }
      if (amount > 0 && bankId) {
        const { error: instErr } = await addInstallment(data.id, amount, date, bankId)
        if (instErr) {
          setSaving(false)
          onSaved()
          return setError('العهدة اتسجلت لكن الدفعة الأولى ما اتسجلتش، ضيفها من صفحة العهدة')
        }
      }
      setSaving(false)
    }
    onSaved()
    onClose()
  }

  return (
    <Dialog title={advance ? 'تعديل العهدة' : 'عهدة جديدة'} subtitle={advance?.holder_name} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="dialog-form">
        <label className="field">
          اسم المستلم (المهندس)
          <input value={holder} onChange={(e) => setHolder(e.target.value)} required autoFocus />
        </label>
        <label className="field">
          رقم واتساب المهندس
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
            dir="ltr"
            placeholder="01012345678 (اختياري)"
          />
        </label>
        {!advance && (
          <div className="field-row">
            <label className="field">
              الدفعة الأولى (ج.م)
              <input
                value={first}
                onChange={(e) => setFirst(e.target.value)}
                inputMode="decimal"
                placeholder="اختياري"
              />
            </label>
            <label className="field">
              التاريخ
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          </div>
        )}
        {!advance && <InstallmentBankField value={bankName} onChange={setBankName} banks={banks.list} />}
        <label className="field">
          ملاحظات
          <input value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        {error && <p className="msg msg-error">{error}</p>}
        <FormActions saving={saving} onClose={onClose} />
      </form>
    </Dialog>
  )
}

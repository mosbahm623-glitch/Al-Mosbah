import { useState, type FormEvent } from 'react'
import Dialog from '../../components/Dialog'
import FormActions from '../../components/FormActions'
import { renameContractor } from '../../lib/contractors/contractors'
import { createContractor } from '../../lib/entries/catalog'

/** A new contractor, or (with `row`) a new name for an existing one. `taken` holds the other contractors' names. */
export default function ContractorDialog({
  row,
  taken = [],
  onClose,
  onSaved,
}: {
  row?: { id: string; name: string }
  taken?: string[]
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState(row?.name ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const clean = name.trim()
    if (clean.length < 2) return setError('اكتب اسم المقاول')
    if (row && clean === row.name) return onClose()
    if (taken.includes(clean)) return setError('فيه مقاول تاني بنفس الاسم ده. لو هو نفسه، استخدم "توحيد أسماء"')
    setSaving(true)
    const ok = row ? !(await renameContractor(row.id, clean)).error : Boolean(await createContractor(clean))
    setSaving(false)
    if (!ok) return setError('ما اتحفظش، جرّب تاني')
    onSaved()
    onClose()
  }

  return (
    <Dialog title={row ? 'تعديل اسم المقاول' : 'مقاول جديد'} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="dialog-form">
        <label className="field">
          اسم المقاول
          <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </label>
        {error && <p className="msg msg-error">{error}</p>}
        <FormActions saving={saving} onClose={onClose} />
      </form>
    </Dialog>
  )
}

import { useState, type FormEvent } from 'react'
import Dialog from '../../components/Dialog'
import FormActions from '../../components/FormActions'
import { useAsync } from '../../lib/core/useAsync'
import { fetchWeeklySettings, saveWeeklySettings, type WeeklySettings } from '../../lib/reports/weeklySummary'

function SettingsForm({ settings, onClose }: { settings: WeeklySettings; onClose: () => void }) {
  const [s, setS] = useState(settings)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (s.enabled && !s.to_admin && !s.to_owner) return setError('اختار مين يوصله التذكير')
    setSaving(true)
    setError(null)
    const { error: err } = await saveWeeklySettings(s)
    setSaving(false)
    if (err) return setError('ما اتحفظش، جرّب تاني')
    onClose()
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="dialog-form">
      <label className="check">
        <input type="checkbox" checked={s.enabled} onChange={(e) => setS({ ...s, enabled: e.target.checked })} />
        ابعت تذكير كل خميس
      </label>
      <div className="msg-to">
        التذكير يوصل لمين
        <div className="msg-to-list">
          <label className="check">
            <input
              type="checkbox"
              checked={s.to_admin}
              disabled={!s.enabled}
              onChange={(e) => setS({ ...s, to_admin: e.target.checked })}
            />
            الأدمن
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={s.to_owner}
              disabled={!s.enabled}
              onChange={(e) => setS({ ...s, to_owner: e.target.checked })}
            />
            المالك
          </label>
        </div>
      </div>
      <p className="muted small">
        التذكير إشعار على الموبايل بيفتح صفحة «ملخص الأسبوع». مفيش حاجة بتتبعت غير الإشعار، والتقرير بتطبعه أنت.
      </p>
      {error && (
        <p className="msg msg-error" role="alert">
          {error}
        </p>
      )}
      <FormActions saving={saving} onClose={onClose} />
    </form>
  )
}

/** Admin only: whether the Thursday reminder is on, and who receives it. */
export default function WeeklySettingsDialog({ onClose }: { onClose: () => void }) {
  const { data, failed } = useAsync<WeeklySettings>(fetchWeeklySettings)
  return (
    <Dialog title="إعدادات تذكير ملخص الأسبوع" onClose={onClose}>
      {data ? (
        <SettingsForm settings={data} onClose={onClose} />
      ) : failed ? (
        <p className="msg msg-error" role="alert">
          الإعدادات ما اتحمّلتش، جرّب تاني
        </p>
      ) : (
        <p className="muted">جارٍ التحميل...</p>
      )}
    </Dialog>
  )
}

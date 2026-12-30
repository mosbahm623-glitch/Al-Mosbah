import { useSyncExternalStore } from 'react'
import { CircleAlert, CircleCheckBig, FileCheck, X } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { closeToast, subscribeToasts, toastSnapshot } from '../lib/core/toast'

const ICON = { added: FileCheck, approved: CircleCheckBig, error: CircleAlert } as const

/** The short messages under the top bar: an entry was added, approved, or something failed. */
export default function Toasts() {
  const { can } = useAuth()
  const toasts = useSyncExternalStore(subscribeToasts, toastSnapshot)
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => {
        const Icon = ICON[t.tone]
        return (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            <Icon size={24} aria-hidden="true" className="toast-icon" />
            <div className="toast-text">
              {t.text}
              {t.seq && can('tools') && (
                <a className="toast-link" href={`#/search?q=${t.seq}`} onClick={() => closeToast(t.id)}>
                  عرض القيد
                </a>
              )}
            </div>
            <button type="button" className="toast-close" aria-label="إغلاق الرسالة" onClick={() => closeToast(t.id)}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        )
      })}
    </div>
  )
}

import { useCallback, useEffect, useState } from 'react'
import {
  BellOff,
  BellRing,
  CheckCheck,
  CheckSquare,
  CircleX,
  FlaskConical,
  HandCoins,
  Bug,
  TriangleAlert,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import LowBalanceReminderDialog from '../components/LowBalanceReminderDialog'
import TestNoticeDialog from '../components/TestNoticeDialog'
import PageHead from '../components/PageHead'
import { clearAll, fetchNotices, markAllRead, markRead, type Notice } from '../lib/notifications/notifications'
import { disablePush, enablePush, pushState, type PushState } from '../lib/notifications/push'
import { countPending } from '../lib/approvals/approvals'
import { notifyDataChanged } from '../lib/core/events'
import { useAsync } from '../lib/core/useAsync'

type InstallEvent = Event & { prompt: () => Promise<void> }
const isIphone = /iphone|ipad|ipod/i.test(navigator.userAgent)
const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

/** Phones deliver notifications best (iPhone: only) when the app is on the home screen. */
function InstallHint() {
  const [prompt, setPrompt] = useState<InstallEvent | null>(null)
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault()
      setPrompt(e as InstallEvent)
    }
    window.addEventListener('beforeinstallprompt', on)
    return () => window.removeEventListener('beforeinstallprompt', on)
  }, [])
  if (isInstalled()) return null
  if (isIphone)
    return (
      <p className="muted small">
        على الآيفون: افتح الموقع من Safari، اضغط زرار المشاركة (المربع والسهم)، واختار "إضافة إلى الشاشة الرئيسية"،
        وافتح التطبيق من الأيقونة وبعدها فعّل الإشعارات.
      </p>
    )
  if (prompt)
    return (
      <button className="btn btn-ghost btn-icon" onClick={() => void prompt.prompt()}>
        تثبيت التطبيق على الموبايل
      </button>
    )
  return null
}

const KIND: Record<Notice['kind'], { icon: LucideIcon; label: string }> = {
  low_balance: { icon: TriangleAlert, label: 'تنبيه رصيد' },
  test: { icon: FlaskConical, label: 'تجريبي' },
  pending_entry: { icon: CheckSquare, label: 'قيد مستني موافقة' },
  advance_low: { icon: HandCoins, label: 'تنبيه عهدة' },
  rejected: { icon: CircleX, label: 'مرفوض' },
  app_error: { icon: Bug, label: 'عطل في التطبيق' },
}
function KindIcon({ kind }: { kind: Notice['kind'] }) {
  // the database can gain a new kind before this page knows it: show a plain bell instead of crashing the page
  const { icon: Icon, label } = KIND[kind] ?? { icon: BellRing, label: 'إشعار' }
  return <Icon size={18} aria-label={label} className={`notice-icon notice-${kind}`} />
}

/** Admin only: what the bell counts besides the notifications below. */
function PendingLink() {
  const load = useCallback(() => countPending().then((data) => ({ data, error: null })), [])
  const { data } = useAsync<number>(load)
  if (!data) return null
  return (
    <a className="msg notice-pending" href="#/approvals">
      <CheckSquare size={18} aria-hidden="true" /> {data} في انتظار اعتمادك، افتح الموافقات
    </a>
  )
}

const when = (iso: string) => new Date(iso).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' })

export default function Notifications() {
  const { profile, isAdmin } = useAuth()
  const list = useAsync(useCallback(() => fetchNotices(), []))
  const [push, setPush] = useState<PushState>('off')
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState(false)
  const [reminding, setReminding] = useState(false)
  const rows = list.data ?? []
  const unread = rows.filter((n) => !n.read_at).length

  useEffect(() => {
    void pushState().then(setPush)
  }, [])

  async function run(job: () => PromiseLike<unknown>) {
    setBusy(true)
    await job()
    setBusy(false)
    notifyDataChanged()
  }

  async function togglePush() {
    if (!profile) return
    setBusy(true)
    setPush(push === 'on' ? await disablePush() : await enablePush(profile.id))
    setBusy(false)
  }

  return (
    <div className="page-stack">
      <PageHead
        title="الإشعارات"
        actions={
          <>
            {isAdmin && (
              <>
                <button className="btn btn-icon" onClick={() => setReminding(true)}>
                  <TriangleAlert size={18} aria-hidden="true" />
                  تذكير المالك بالمشاريع الأقل من 50 ألف
                </button>
                <button className="btn btn-ghost btn-icon" onClick={() => setTesting(true)}>
                  <FlaskConical size={18} aria-hidden="true" />
                  إشعار تجريبي
                </button>
              </>
            )}
            {rows.length > 0 && (
              <>
                <button
                  className="btn btn-ghost btn-icon"
                  disabled={busy || unread === 0}
                  onClick={() => void run(markAllRead)}
                >
                  <CheckCheck size={18} aria-hidden="true" />
                  تعليم الكل كمقروء
                </button>
                <button className="btn btn-ghost btn-icon" disabled={busy} onClick={() => void run(clearAll)}>
                  <Trash2 size={18} aria-hidden="true" />
                  مسح الكل
                </button>
              </>
            )}
          </>
        }
      />

      {isAdmin && <PendingLink />}

      <section className="panel notice-push">
        <InstallHint />
        {push === 'unsupported' && (
          <p className="muted small">
            المتصفح ده مش بيدعم إشعارات الموبايل
            {isIphone ? ' من غير تثبيت التطبيق على الشاشة الرئيسية (iOS 16.4 أو أحدث)' : ''}.
          </p>
        )}
        {push === 'blocked' && (
          <p className="msg msg-error">
            الإشعارات متقفولة لموقع Legacy ERP. افتحها من إعدادات المتصفح للموقع وبعدين ارجع هنا.
          </p>
        )}
        {(push === 'on' || push === 'off') && (
          <>
            <p className="muted small">
              {push === 'on'
                ? 'إشعارات الموبايل شغّالة على الجهاز ده.'
                : 'فعّل إشعارات الموبايل عشان توصلك حتى والتطبيق مقفول.'}
            </p>
            <button className="btn btn-icon" disabled={busy} onClick={() => void togglePush()}>
              {push === 'on' ? <BellOff size={18} aria-hidden="true" /> : <BellRing size={18} aria-hidden="true" />}
              {push === 'on' ? 'إيقاف إشعارات الموبايل' : 'تفعيل إشعارات الموبايل'}
            </button>
          </>
        )}
      </section>

      {list.failed && <p className="msg msg-error">مقدرناش نحمّل الإشعارات، جرّب تاني</p>}
      {list.loading && !list.data && <p className="muted">جارٍ التحميل...</p>}
      {list.data && rows.length === 0 && <div className="card empty">مفيش إشعارات.</div>}

      {rows.length > 0 && (
        <ul className="notice-list">
          {rows.map((n) => (
            <li key={n.id} className={n.read_at ? 'notice' : 'notice notice-new'}>
              <a
                href={n.url ?? '#/'}
                onClick={() => {
                  void markRead(n.id).then(notifyDataChanged)
                }}
              >
                <KindIcon kind={n.kind} />
                <span className="notice-text">
                  <strong>{n.title}</strong>
                  {n.body && <span className="muted small">{n.body}</span>}
                  <span className="muted small">{when(n.created_at)}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {testing && <TestNoticeDialog onClose={() => setTesting(false)} />}
      {reminding && <LowBalanceReminderDialog onClose={() => setReminding(false)} />}
    </div>
  )
}

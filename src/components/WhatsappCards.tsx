import { useEffect, useState, type FormEvent } from 'react'
import { MessageCircle } from 'lucide-react'
import { sendCustodyNotice } from '../lib/advances/whatsapp'
import { prepare, savePhone, type Ready } from '../lib/whatsapp/data'
import { waLink, waPhone } from '../lib/whatsapp/message'
import { onOffer } from '../lib/core/whatsappOffer'

type Item = { key: string; ready: Ready }

function Card({ ready, onDone }: { ready: Ready; onDone: () => void }) {
  const [phone, setPhone] = useState(ready.phone)
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const clean = waPhone(value)
    if (!clean) return setError('اكتب رقم موبايل مصري صحيح')
    if (!(await savePhone(ready.owner, ready.ownerId, clean))) return setError('الرقم ما اتحفظش، جرّب تاني')
    setError(null)
    setPhone(clean)
  }

  return (
    <section className="card">
      <p className="strong">رسالة واتساب لـ {ready.name}</p>
      {phone ? (
        <p>
          <a
            className="btn btn-icon"
            href={waLink(phone, ready.text)}
            target="_blank"
            rel="noreferrer"
            onClick={onDone}
          >
            <MessageCircle size={18} aria-hidden="true" />
            إرسال واتساب
          </a>{' '}
          <button className="btn btn-ghost" onClick={() => setPhone('')}>
            تغيير الرقم
          </button>{' '}
          <button className="btn btn-ghost" onClick={onDone}>
            تخطي
          </button>
        </p>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="dialog-form">
          <label className="field">
            رقم الواتساب
            <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="tel" dir="ltr" />
          </label>
          <p>
            <button className="btn">حفظ الرقم</button>{' '}
            <button type="button" className="btn btn-ghost" onClick={onDone}>
              تخطي
            </button>
          </p>
        </form>
      )}
      {error && (
        <p className="msg msg-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

/** Admin only: after a payment is approved or recorded. Custody payments are sent by themselves; the rest are offered. */
export default function WhatsappCards() {
  const [items, setItems] = useState<Item[]>([])
  const [failed, setFailed] = useState(false)

  useEffect(
    () =>
      onOffer((o) => {
        const key = `${o.kind}-${o.id}`
        const offer = () =>
          prepare(o)
            .then((ready) => {
              if (ready) setItems((list) => [...list.filter((i) => i.key !== key), { key, ready }])
            })
            .catch(() => setFailed(true))
        // custody payments go out by themselves; the manual card only shows when that did not work
        if (o.kind === 'custody') void sendCustodyNotice(o.id).then((sent) => (sent ? undefined : offer()))
        else void offer()
      }),
    [],
  )

  if (!failed && !items.length) return null
  // fixed over the page: shown where the admin is looking, however far down the page is scrolled
  return (
    <div
      style={{
        position: 'fixed',
        insetInline: '1rem',
        bottom: 'calc(1rem + env(safe-area-inset-bottom))',
        maxWidth: '28rem',
        maxHeight: '70vh',
        overflowY: 'auto',
        marginInline: 'auto',
        zIndex: 1000,
        display: 'grid',
        gap: '0.5rem',
        boxShadow: '0 8px 30px rgb(0 0 0 / 0.3)',
        borderRadius: '1rem',
        background: 'Canvas',
      }}
    >
      {failed && (
        <p className="msg msg-error" role="alert" onClick={() => setFailed(false)}>
          رسالة الواتساب ما اتجهزتش، اتأكد من النت (دوس هنا للإخفاء)
        </p>
      )}
      {items.map((i) => (
        <Card key={i.key} ready={i.ready} onDone={() => setItems((list) => list.filter((x) => x.key !== i.key))} />
      ))}
    </div>
  )
}

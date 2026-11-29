import { useCallback, useRef, useState } from 'react'
import { Phone, PhoneOff } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import PageHead from '../../components/PageHead'
import { todayISO } from '../../lib/core/format'
import { useAsync } from '../../lib/core/useAsync'
import { useSubmitGuard } from '../../lib/core/useSubmitGuard'
import { fetchVoiceData, saveDraft, type VoiceData } from '../../lib/voice/data'
import { asCustodyExpense, toDrafts, type Draft } from '../../lib/voice/drafts'
import { describeCall } from '../../lib/voice/diag'
import { toReport, type VoiceReport } from '../../lib/voice/report'
import { useLive } from '../../lib/voice/useLive'
import CallStatus from './CallStatus'
import DraftCard from './DraftCard'
import ReportOffer from './ReportOffer'
import { useDuplicates } from './useDuplicates'

/** The admin and whoever he opened it for: say the entries, check the cards, save. Nothing is saved by itself. */
export default function VoiceEntry() {
  const { profile, can } = useAuth()
  const uid = profile?.id ?? ''
  const role = profile?.role ?? 'user'
  const mayEditCustody = can('advances', 'edit')
  const load = useCallback(() => fetchVoiceData({ id: uid, role, mayEditCustody }), [uid, role, mayEditCustody])
  const data = useAsync<VoiceData>(load)
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [demo, setDemo] = useState(false)
  const [reply, setReply] = useState('')
  const [report, setReport] = useState<VoiceReport | null>(null)
  const [done, setDone] = useState<string[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState<string | null>(null)
  const guard = useSubmitGuard()
  const duplicate = useDuplicates(drafts, demo ? null : data.data)

  // the model sends the call's whole list each time; cards that were there before the call stay as they are
  const beforeCall = useRef<Draft[]>([])
  const offer = (asked: Parameters<typeof toReport>[0], trial: boolean) => {
    if (data.data && !trial && !data.data.custodyOnly) setReport(toReport(asked, data.data))
  }
  const call = useLive(
    (heard, said, trial) => {
      if (!data.data) return
      const lists = trial ? null : data.data
      const cards = toDrafts(heard, lists, [], todayISO())
      const added = data.data.custodyOnly ? cards.map((d) => asCustodyExpense(d, lists?.custodies ?? [])) : cards
      setDemo(trial)
      setReply(said)
      setErrors({})
      setDrafts([...(trial ? [] : beforeCall.current), ...added])
    },
    offer,
    setError,
  )
  const calling = call.state !== 'off'
  function dial(older: boolean) {
    if (!data.data) return
    setError(null)
    setReply('')
    setReport(null)
    beforeCall.current = drafts
    void call.start(todayISO(), data.data, older)
  }
  const remove = (id: string) => setDrafts((list) => list.filter((d) => d.id !== id))

  async function save(draft: Draft) {
    if (!data.data) return
    setSaving(draft.id)
    const r = await saveDraft(draft, data.data)
    setSaving(null)
    if (r.error !== null) return setErrors((e) => ({ ...e, [draft.id]: r.error }))
    setDone((list) => [...list, r.note])
    remove(draft.id)
  }

  // the cards are frozen during the call, so what the model sends can't undo typing
  const frozen = calling || saving !== null

  return (
    <div className="page-stack quick-page">
      <PageHead
        title="التسجيل بالصوت"
        note={
          role === 'user'
            ? 'قول مصروفات العهدة، راجعها، واحفظ.'
            : 'قول القيود، راجعها، واحفظ. أو اطلب تقرير: «كشف حساب بنك كذا».'
        }
      />
      {data.data?.custodyOnly && data.data.custodies.length === 0 && (
        <p className="msg msg-error">مفيش عهدة مفتوحة تقدر تسجّل عليها. كلّم الأدمن.</p>
      )}
      {demo && (
        <p className="msg msg-error" role="status">
          وضع تجربة: الأسماء وهمية ومفيش حفظ. متقولش بيانات حقيقية.
        </p>
      )}
      <div className="voice-mic">
        <button
          type="button"
          className={calling ? 'btn btn-danger' : 'btn'}
          onClick={() => (calling ? call.stop() : dial(false))}
          disabled={!data.data || saving !== null}
        >
          {calling ? <PhoneOff size={20} aria-hidden="true" /> : <Phone size={20} aria-hidden="true" />}
          {call.state === 'connecting' ? 'بيتصل...' : calling ? 'إنهاء المكالمة' : 'مكالمة لحظية'}
        </button>
        {!calling && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => dial(true)}
            disabled={!data.data || saving !== null}
          >
            <Phone size={20} aria-hidden="true" />
            مكالمة بالموديل القديم
          </button>
        )}
      </div>
      {call.state === 'on' && (
        <p className="msg" role="status">
          سامعك، اتكلم. وبعد ما تخلص اقفل المكالمة وراجع الكروت.{call.heard && ` «${call.heard}»`}
        </p>
      )}
      {call.state === 'on' && <CallStatus {...describeCall(call.stats, call.stats.at)} />}
      {data.failed && <p className="msg msg-error">مقدرناش نحمّل القوايم، جرّب تاني</p>}
      {error && <p className="msg msg-error">{error}</p>}
      {reply && (
        <p className="msg" role="status">
          {reply}
        </p>
      )}
      {report && <ReportOffer report={report} onOpen={call.stop} />}
      {done.map((note, i) => (
        <p className="msg msg-ok" key={i}>
          {note}
        </p>
      ))}
      {drafts.map((d) => (
        <DraftCard
          key={d.id}
          draft={d}
          data={demo ? null : data.data}
          busy={frozen}
          error={errors[d.id]}
          duplicate={duplicate(d)}
          onChange={(patch) => setDrafts((list) => list.map((x) => (x.id === d.id ? { ...x, ...patch } : x)))}
          onSave={() => void guard(() => save(d))}
          onRemove={() => remove(d.id)}
        />
      ))}
    </div>
  )
}

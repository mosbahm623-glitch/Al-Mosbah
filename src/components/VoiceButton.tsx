import { Mic } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'

type Props = {
  /** the person this screen offers it to: a plain user in the entry form, the owner on the quick entry page */
  role: 'user' | 'owner'
  onOpen?: () => void
}

/** Opens voice entry from the screen where the person records. Only for whoever the admin opened it for. */
export default function VoiceButton({ role, onOpen }: Props) {
  const { profile, canVoice } = useAuth()
  if (!canVoice || profile?.role !== role) return null
  return (
    <a className="btn btn-ghost btn-icon span-2" href="#/voice-entry" onClick={onOpen}>
      <Mic size={18} aria-hidden="true" />
      التسجيل بالصوت
    </a>
  )
}

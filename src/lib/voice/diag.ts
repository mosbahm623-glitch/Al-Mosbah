/** What the live call is doing right now, so a silent call shows where it stopped. */
export type CallStats = {
  /** 40ms pieces that came out of the microphone */
  chunks: number
  /** pieces handed to the open connection */
  sent: number
  /** loudest sample of the whole call, 0 to 1 */
  peak: number
  /** when the microphone last picked up a voice, and when Google last said anything (0: never) */
  loudAt: number
  answeredAt: number
  /** bytes still waiting to leave the phone */
  waiting: number
  /** the audio engine's own state */
  engine: string
}

export const NO_STATS: CallStats = { chunks: 0, sent: 0, peak: 0, loudAt: 0, answeredAt: 0, waiting: 0, engine: '' }

/** Louder than this counts as someone talking. */
export const VOICE_PEAK = 0.04
const SLOW_BYTES = 150_000
const NO_ANSWER_MS = 8_000

export function describeCall(s: CallStats, now: number) {
  const mic = !s.chunks
    ? 'مفيش صوت طالع منه'
    : !s.peak
      ? 'بيطلّع سكوت تام'
      : s.loudAt && now - s.loudAt < 1500
        ? 'سامع صوتك'
        : 'شغال، ومفيش كلام دلوقتي'
  const sending = !s.sent ? 'ما اتبعتش حاجة' : `${Math.floor(s.sent / 25)} ثانية`
  const lines = [
    `المايك: ${mic}`,
    `اتبعت: ${sending}${s.waiting > SLOW_BYTES ? ' (النت بطيء)' : ''}`,
    `جوجل: ${s.answeredAt ? 'ردت' : 'لسه ما ردتش'}`,
  ]
  if (s.engine && s.engine !== 'running') lines.push(`محرك الصوت واقف (${s.engine})`)
  const unanswered = s.loudAt > s.answeredAt && now - s.loudAt > NO_ANSWER_MS
  return { lines, warning: unanswered ? 'مفيش رد من جوجل. اقفل المكالمة وابدأ واحدة جديدة.' : '' }
}

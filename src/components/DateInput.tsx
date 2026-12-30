import { useRef, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { dateSlashes, parseDate } from '../lib/core/format'

type Props = { value: string; onChange: (iso: string) => void }

/**
 * A date shown as dd/mm/yyyy on every device (the browser's own date field follows the device language). It can be
 * typed, or picked from the device's calendar: on a phone the whole field opens it, on a computer its icon does.
 */
export default function DateInput({ value, onChange }: Props) {
  // what is being typed, until it is a real date
  const [draft, setDraft] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  function take(iso: string) {
    // an unfinished date stops the form from saving with the previous one
    input.current?.setCustomValidity(iso ? '' : 'اكتب التاريخ كده: يوم/شهر/سنة')
    if (iso) onChange(iso)
  }

  return (
    <span className="date-input">
      <input
        ref={input}
        value={draft ?? dateSlashes(value)}
        onChange={(e) => {
          setDraft(e.target.value)
          take(parseDate(e.target.value))
        }}
        onBlur={() => draft !== null && parseDate(draft) && setDraft(null)}
        inputMode="numeric"
        placeholder="dd/mm/yyyy"
        dir="ltr"
        autoComplete="off"
        required
      />
      <CalendarDays size={18} aria-hidden="true" />
      <input
        type="date"
        className="date-native"
        aria-label="اختيار اليوم من النتيجة"
        value={value}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker()
          } catch {
            // an older browser opens it by itself
          }
        }}
        onChange={(e) => {
          if (!e.target.value) return
          setDraft(null)
          take(e.target.value)
        }}
      />
    </span>
  )
}

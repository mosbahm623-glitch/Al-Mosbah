import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { suggest } from '../lib/core/suggest'
import ShowAllButton from './ShowAllButton'
import { selectAll, useFloatingList } from './useFloatingList'

type Props = {
  label: string
  value: string
  options: readonly string[]
  placeholder: string
  disabled?: boolean
  /** true: any typed text is the value (suggestions only); false: the value can only be picked from the list */
  freeText?: boolean
  /** a roomy box that wraps long text and grows with it, so nothing is cut off or scrolls */
  multiline?: boolean
  onChange: (value: string) => void
  /** shown on the label line, at the far end (a small checkbox, say), so it takes no row of its own */
  labelExtra?: ReactNode
  /** Saves a typed name that is not in the list and returns it, or null when it failed. */
  onCreate?: (name: string) => Promise<string | null>
}

/** A field you type in: the names with the same letters show up to pick from. The arrow shows the whole list. */
export default function SearchSelect({
  label,
  value,
  options,
  placeholder,
  disabled,
  freeText,
  multiline,
  onChange,
  labelExtra,
  onCreate,
}: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const { box, listProps } = useFloatingList(open, () => {
    setOpen(false)
    setQuery(null)
  })
  const area = useRef<HTMLTextAreaElement>(null)

  const text = query ?? value

  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [text, multiline])
  const q = (query ?? '').trim().toLowerCase()
  // typing leaves only what has the same letters; a field opened on its old value shows those first, then the rest
  const shown = suggest(options, text, (o) => o, query === null)
  const exact = options.some((o) => o.toLowerCase() === q)

  function pick(v: string) {
    onChange(v)
    setQuery(null)
    setOpen(false)
  }

  async function create() {
    setBusy(true)
    setFailed(false)
    const created = await onCreate?.((query ?? '').trim())
    setBusy(false)
    if (created === null || created === undefined) return setFailed(true)
    pick(created)
  }

  return (
    <div className="field">
      {labelExtra ? (
        <span className="label-row">
          {label}
          {labelExtra}
        </span>
      ) : (
        label
      )}
      <div
        className="bank-picker"
        ref={box}
        onBlur={() => {
          setOpen(false)
          setQuery(null)
        }}
      >
        <div className="bank-picker-box">
          {multiline ? (
            <textarea
              ref={area}
              rows={2}
              className="multiline"
              value={text}
              disabled={disabled}
              placeholder={placeholder}
              aria-label={label}
              autoComplete="off"
              onChange={(e) => {
                setQuery(e.target.value)
                if (freeText || !e.target.value) onChange(e.target.value)
                setOpen(Boolean(e.target.value.trim()))
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setOpen(false)
                if (e.key === 'Enter') e.preventDefault()
              }}
            />
          ) : (
            <input
              value={text}
              disabled={disabled}
              placeholder={placeholder}
              aria-label={label}
              autoComplete="off"
              onChange={(e) => {
                setQuery(e.target.value)
                if (freeText || !e.target.value) onChange(e.target.value)
                setOpen(Boolean(e.target.value.trim()))
              }}
              onFocus={(e) => selectAll(e.currentTarget)}
              onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
            />
          )}
          <ShowAllButton
            label={label}
            disabled={disabled}
            onClick={() => {
              setQuery(null)
              setOpen(!open)
            }}
          />
        </div>
        {open && !(freeText && query && shown.length === 0) && (
          <ul {...listProps}>
            {shown.map((o) => (
              <li key={o}>
                <button
                  type="button"
                  role="option"
                  aria-selected={o === value}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(o)}
                >
                  {o}
                </button>
              </li>
            ))}
            {onCreate && q && !exact && (
              <li>
                <button
                  type="button"
                  disabled={busy}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void create()}
                >
                  ＋ إضافة «{(query ?? '').trim()}»
                </button>
              </li>
            )}
            {shown.length === 0 && !(onCreate && q) && <li className="muted bank-picker-empty">مفيش نتايج</li>}
          </ul>
        )}
      </div>
      {failed && <span className="msg msg-error">ما اتضافش، جرّب تاني</span>}
    </div>
  )
}

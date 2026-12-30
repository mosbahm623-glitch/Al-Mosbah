import { useState } from 'react'
import type { BankChoice } from '../lib/core/lookups'
import BankLogo from './BankLogo'
import { suggest } from '../lib/core/suggest'
import ShowAllButton from './ShowAllButton'
import { selectAll, useFloatingList } from './useFloatingList'

type Props = {
  value: string
  onChange: (name: string) => void
  banks: BankChoice[]
  placeholder: string
}

/** Bank field with a list that shows each bank's logo. Typing narrows the list; the bank itself is always picked from it. */
export default function BankPicker({ value, onChange, banks, placeholder }: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState<string | null>(null)
  const shut = () => {
    setOpen(false)
    setQuery(null)
  }
  const pick = (name: string) => {
    onChange(name)
    shut()
  }
  const { box, listProps } = useFloatingList(open, shut)
  const chosen = banks.find((b) => b.name === value)
  const text = query ?? value
  const shown = suggest(banks, text, (b) => b.name, query === null)

  return (
    <div className="bank-picker" ref={box} onBlur={shut}>
      <div className="bank-picker-box">
        {chosen && query === null && <BankLogo logo={chosen.logo} name={chosen.name} />}
        <input
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            setQuery(e.target.value)
            if (!e.target.value) onChange('')
            setOpen(Boolean(e.target.value.trim()))
          }}
          onFocus={(e) => selectAll(e.currentTarget)}
          onKeyDown={(e) => e.key === 'Escape' && shut()}
          autoComplete="off"
        />
        <ShowAllButton
          label="البنك"
          onClick={() => {
            setQuery(null)
            setOpen(!open)
          }}
        />
      </div>
      {open && (
        <ul {...listProps}>
          {!query && (
            <li>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick('')}>
                <span className="muted">من غير اختيار</span>
              </button>
            </li>
          )}
          {shown.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                role="option"
                aria-selected={b.name === value}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(b.name)}
              >
                <BankLogo logo={b.logo} name={b.name} />
                {b.name}
              </button>
            </li>
          ))}
          {shown.length === 0 && <li className="muted bank-picker-empty">مفيش بنوك</li>}
        </ul>
      )}
    </div>
  )
}

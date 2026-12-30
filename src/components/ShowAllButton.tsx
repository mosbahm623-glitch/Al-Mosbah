import { ChevronDown } from 'lucide-react'

/** The small arrow inside a list field: shows every choice without typing, and without opening the phone keyboard. */
export default function ShowAllButton({
  label,
  disabled,
  onClick,
}: {
  label: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="bank-picker-all"
      aria-label={`عرض كل الاختيارات: ${label}`}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      <ChevronDown size={18} aria-hidden="true" />
    </button>
  )
}

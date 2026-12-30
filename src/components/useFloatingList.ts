import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

const GAP = 4
const MARGIN = 8
const MAX = 300
/** smaller than this is not worth opening into: the list takes it anyway and the form scrolls to it */
const MIN = 130

/** iPhones lay a bar (the ✓ and the arrows) over the page just above the keyboard, and don't count it. */
const IOS_BAR = 60
const isIphone = /iphone|ipad|ipod/i.test(navigator.userAgent)

/** Marks the old value, so the first letter typed replaces it. Later: the tap itself puts the cursor back. */
export function selectAll(el: HTMLInputElement) {
  const old = el.value
  if (!old) return
  setTimeout(() => {
    // typed already: marking now would make the next letter wipe it
    if (document.activeElement === el && el.value === old) el.select()
  }, 0)
}

/** The one list that is open now: opening another closes it. */
let closeOpenOne: (() => void) | null = null

export type Spot = { up: boolean; maxHeight: number }

/** Where a list `wanted` px tall goes: under its field, or over it when it doesn't fit there and there is more room. */
export function placeList(
  field: { top: number; bottom: number },
  area: { top: number; bottom: number },
  wanted: number,
) {
  const below = area.bottom - field.bottom - GAP - MARGIN
  const above = field.top - area.top - GAP - MARGIN
  const up = below < wanted && above > below
  return { up, maxHeight: Math.max(MIN, Math.floor(up ? above : below)) }
}

/** The part of the screen a list may use: what the keyboard leaves, inside the dialog, under the top bar. */
function visibleArea(box: HTMLElement) {
  const view = window.visualViewport
  const top = view?.offsetTop ?? 0
  const height = view?.height ?? window.innerHeight
  const keyboard = window.innerHeight - height > 120
  const bottom = top + height - (isIphone && keyboard ? IOS_BAR : 0)
  const holder = box.closest('dialog')?.getBoundingClientRect()
  if (holder) return { top: Math.max(top, holder.top), bottom: Math.min(bottom, holder.bottom) }
  return { top: Math.max(top, document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0), bottom }
}

/** A list that floats over the form under its field: one open at a time, and always inside the screen. */
export function useFloatingList(open: boolean, close: () => void) {
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const [spot, setSpot] = useState<Spot | null>(null)
  const latestClose = useRef(close)
  useEffect(() => {
    latestClose.current = close
  })

  const place = useCallback(() => {
    if (!box.current || !list.current) return
    const area = visibleArea(box.current)
    // scrollHeight: the full list, whatever height it is squeezed to now
    const wanted = Math.min(list.current.scrollHeight + 2, MAX, window.innerHeight * 0.45)
    const next = placeList(box.current.getBoundingClientRect(), area, wanted)
    setSpot((s) => (s && s.up === next.up && s.maxHeight === next.maxHeight ? s : next))
  }, [])

  // after every render while open: typing makes the list shorter or longer
  useLayoutEffect(() => {
    if (open) place()
  })

  useEffect(() => {
    if (!open) return
    const me = () => latestClose.current()
    closeOpenOne?.()
    closeOpenOne = me
    const onScroll = (e: Event) => {
      if (e.target !== list.current) place()
    }
    // opened by its arrow, the field has no focus to lose: a press anywhere else closes it
    const onPress = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) me()
    }
    document.addEventListener('pointerdown', onPress)
    // the phone keyboard slides in after the field was tapped
    window.visualViewport?.addEventListener('resize', place)
    window.addEventListener('resize', place)
    document.addEventListener('scroll', onScroll, true)
    return () => {
      if (closeOpenOne === me) closeOpenOne = null
      window.visualViewport?.removeEventListener('resize', place)
      window.removeEventListener('resize', place)
      document.removeEventListener('scroll', onScroll, true)
      document.removeEventListener('pointerdown', onPress)
    }
  }, [open, place])

  return {
    box,
    listProps: {
      ref: list,
      className: `bank-picker-list${spot?.up ? ' is-up' : ''}`,
      role: 'listbox',
      style: spot ? { maxHeight: `min(45vh, ${MAX}px, ${spot.maxHeight}px)` } : undefined,
      // pressing the list's own scrollbar must not take the focus from the field, which would close the list
      onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault(),
    },
  }
}

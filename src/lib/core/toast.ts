/** `added` waits for approval (blue), `approved` counts now (green), `error` stays until it is closed (red). */
export type Tone = 'added' | 'approved' | 'error'
export type Toast = { id: number; tone: Tone; text: string; seq?: number }

const SHOWN_FOR = 5000
const MAX = 3
let nextId = 1
let toasts: Toast[] = []
const listeners = new Set<() => void>()

function set(next: Toast[]) {
  toasts = next
  listeners.forEach((f) => f())
}

export const toastSnapshot = () => toasts
export function subscribeToasts(f: () => void) {
  listeners.add(f)
  return () => void listeners.delete(f)
}
export const closeToast = (id: number) => set(toasts.filter((t) => t.id !== id))

/** Says what really happened: call it only after the server answered. `seq` adds a link to that entry. */
export function showToast(tone: Tone, text: string, seq?: number) {
  const id = nextId++
  // a new answer replaces the last error: the person has already tried again
  set([...toasts.filter((t) => t.tone !== 'error'), { id, tone, text, seq }].slice(-MAX))
  if (tone !== 'error') setTimeout(() => closeToast(id), SHOWN_FOR)
}

const FRESH_FOR = 10_000
const fresh = new Map<string, number>()
/** Entries recorded on this device a moment ago: their row lights up in the list. */
export const markFresh = (id: string) => void fresh.set(id, Date.now())
export const isFresh = (id: string) => Date.now() - (fresh.get(id) ?? 0) < FRESH_FOR

/** «قيد واحد» / «قيدين» / «5 قيود» / «12 قيد» */
export function entriesCount(n: number) {
  if (n === 1) return 'قيد واحد'
  if (n === 2) return 'قيدين'
  return `${n} ${n % 100 >= 3 && n % 100 <= 10 ? 'قيود' : 'قيد'}`
}

import { useMemo, useState } from 'react'
import { summarize, type PendingEntry } from '../../lib/approvals/approvals'
import { money } from '../../lib/core/format'
import { entriesCount } from '../../lib/core/toast'

const SHOWN_FOR = 2500

type Mark = { entry: PendingEntry; at: number; by: string }

/** Keeps an approved card in its place, marked green, for a moment before it leaves the list. */
export function useJustApproved() {
  const [marks, setMarks] = useState<Mark[]>([])
  // stays after the mark goes, so a slow reload can never bring the card back as waiting; one sent back has a new rev
  const [decided, setDecided] = useState<Set<string>>(new Set())
  return useMemo(
    () => ({
      has: (e: PendingEntry) => decided.has(`${e.id}:${e.rev}`),
      by: (id: string) => marks.find((m) => m.entry.id === id)?.by,
      add(items: PendingEntry[], shown: PendingEntry[], by: string) {
        const added = items.map((entry) => ({ entry, at: shown.findIndex((r) => r.id === entry.id), by }))
        setMarks((list) => [...list, ...added])
        setDecided((s) => new Set([...s, ...items.map((e) => `${e.id}:${e.rev}`)]))
        setTimeout(() => setMarks((list) => list.filter((m) => !added.includes(m))), SHOWN_FOR)
      },
      merge(rows: PendingEntry[]) {
        const out = [...rows]
        for (const m of [...marks].sort((a, b) => a.at - b.at)) out.splice(m.at, 0, m.entry)
        return out
      },
    }),
    [marks, decided],
  )
}

/** «تم اعتماد القيد رقم 12», or how many and how much for several; `done` is how many really went through. */
export function approvedText(items: PendingEntry[], done: number) {
  if (done < items.length) return `تم اعتماد ${done} من ${entriesCount(items.length)}`
  if (items.length === 1) return `تم اعتماد القيد رقم ${items[0].seq}`
  return `تم اعتماد ${entriesCount(done)} بإجمالي ${money(summarize(items).total)} ج.م`
}

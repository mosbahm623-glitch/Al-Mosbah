/** The same word however it is typed: أ/إ/آ as ا, ة as ه, ى as ي, no tashkeel, Latin digits, small letters. */
export const foldText = (s: string) =>
  s
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim()

/** 0: starts with it, 1: one of its words does, 2: holds it anywhere, 3: holds all the typed words, -1: no match */
function rank(name: string, typed: string) {
  if (name.startsWith(typed)) return 0
  if (name.includes(` ${typed}`)) return 1
  if (name.includes(typed)) return 2
  return typed.split(' ').every((w) => name.includes(w)) ? 3 : -1
}

/**
 * The names that hold the typed letters, closest first. `all`: the rest follow them instead of being left out (a field
 * just opened on the value it already has: that text was not typed as a search).
 */
export function suggest<T>(list: readonly T[], typed: string, nameOf: (item: T) => string, all = false): T[] {
  const q = foldText(typed)
  if (!q) return [...list]
  return list
    .map((item) => ({ item, r: rank(foldText(nameOf(item)), q) }))
    .filter((x) => all || x.r >= 0)
    .map((x) => (x.r < 0 ? { ...x, r: 9 } : x))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.item)
}

export type Offer = { kind: 'entry' | 'custody'; id: string }

const listeners = new Set<(o: Offer) => void>()

/** Says a payment was just approved or recorded; the card on screen decides whether a message fits it. */
export const offerWhatsapp = (o: Offer) => listeners.forEach((f) => f(o))

export function onOffer(f: (o: Offer) => void) {
  listeners.add(f)
  return () => void listeners.delete(f)
}

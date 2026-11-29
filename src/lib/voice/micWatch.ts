/** How long the microphone may give nothing before it is opened again. */
export const QUIET_MS = 2_000
/** How many times it is opened again before the call gives up. */
export const MAX_REOPENS = 3

/**
 * Watches that sound really comes out of the microphone (an iPhone sometimes opens it and gives nothing).
 * Sound of any loudness counts; exact silence from a microphone that never gave anything else does not.
 */
export function micWatch(now: () => number = Date.now) {
  let since = 0 // when the last sound came, or the last opening (0: not listening yet)
  let heard = false
  let reopens = 0
  return {
    opened() {
      since = now()
      heard = false
    },
    piece(peak: number) {
      if (peak > 0) heard = true
      if (!heard) return
      since = now()
      reopens = 0
    },
    next(): 'wait' | 'reopen' | 'dead' {
      if (!since || now() - since < QUIET_MS) return 'wait'
      if (reopens >= MAX_REOPENS) return 'dead'
      reopens += 1
      return 'reopen'
    },
  }
}

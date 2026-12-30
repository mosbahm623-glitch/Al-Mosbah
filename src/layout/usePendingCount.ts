import { useEffect, useState } from 'react'
import { countPending } from '../lib/approvals/approvals'
import { APPROVALS_CHANGED, DATA_CHANGED } from '../lib/core/events'
import { useRoute } from './route'

/** Entries waiting for approval (admins only); refreshed on navigation, after a decision, when anyone saves, and every minute. */
export function usePendingCount(enabled: boolean) {
  const [count, setCount] = useState(0)
  const route = useRoute()

  useEffect(() => {
    if (!enabled) return
    let active = true
    const load = () => void countPending().then((n) => active && setCount(n))
    load()
    window.addEventListener(APPROVALS_CHANGED, load)
    window.addEventListener(DATA_CHANGED, load)
    const timer = window.setInterval(load, 60_000)
    return () => {
      active = false
      window.removeEventListener(APPROVALS_CHANGED, load)
      window.removeEventListener(DATA_CHANGED, load)
      window.clearInterval(timer)
    }
  }, [enabled, route])

  return enabled ? count : 0
}

import { useEffect, useRef, useState } from 'react'
import { countUnread, countUnreadPending } from '../lib/notifications/notifications'
import { DATA_CHANGED } from '../lib/core/events'
import { playChime, unlockChime } from '../lib/notifications/chime'

/**
 * The number on the bell; follows the live updates and rings when a new notification arrives. For the admin it is what
 * waits for his approval (`pending`) plus his other unread notifications, so it goes down as he approves.
 */
export function useUnread(pending: number, isAdmin: boolean) {
  const [count, setCount] = useState(0)
  const previous = useRef<number | null>(null)
  useEffect(() => {
    let active = true
    const load = () =>
      void Promise.all([countUnread(), isAdmin ? countUnreadPending() : 0]).then(([n, waiting]) => {
        if (!active) return
        // the first load only shows what is already waiting: ring just for what arrives after it
        if (previous.current !== null && n > previous.current) playChime()
        previous.current = n
        setCount(n - waiting)
      })
    load()
    window.addEventListener(DATA_CHANGED, load)
    const stopUnlock = unlockChime()
    return () => {
      active = false
      window.removeEventListener(DATA_CHANGED, load)
      stopUnlock()
    }
  }, [isAdmin])
  return isAdmin ? count + pending : count
}

import { describe, expect, it } from 'vitest'
import { MAX_REOPENS, QUIET_MS, micWatch } from '../voice/micWatch'

describe('microphone watch', () => {
  let time = 1000
  const watch = () => micWatch(() => time)

  it('does nothing before listening starts', () => {
    const w = watch()
    time += QUIET_MS * 2
    expect(w.next()).toBe('wait')
  })

  it('opens a silent microphone again a few times, then gives up', () => {
    const w = watch()
    w.opened()
    for (let i = 0; i < MAX_REOPENS; i++) {
      w.piece(0)
      time += QUIET_MS
      expect(w.next()).toBe('reopen')
      w.opened()
    }
    time += QUIET_MS
    expect(w.next()).toBe('dead')
  })

  it('leaves a working microphone alone, and notices when it stops', () => {
    const w = watch()
    w.opened()
    w.piece(0.01)
    time += QUIET_MS - 1
    w.piece(0) // a quiet room after real sound is still a working microphone
    time += QUIET_MS - 1
    expect(w.next()).toBe('wait')
    time += QUIET_MS
    expect(w.next()).toBe('reopen')
  })
})

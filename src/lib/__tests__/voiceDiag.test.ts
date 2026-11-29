import { describe, expect, it } from 'vitest'
import { NO_STATS, describeCall } from '../voice/diag'

describe('describeCall', () => {
  it('says nothing came out of the microphone', () => {
    const { lines, warning } = describeCall({ ...NO_STATS, engine: 'suspended' }, 1000)
    expect(lines[0]).toContain('مفيش صوت')
    expect(lines.at(-1)).toContain('suspended')
    expect(warning).toBe('')
  })

  it('warns when a voice got no answer for a while', () => {
    const s = { ...NO_STATS, chunks: 100, sent: 100, peak: 0.5, loudAt: 5000, engine: 'running' }
    expect(describeCall(s, 6000).warning).toBe('')
    expect(describeCall(s, 14_000).warning).toContain('مفيش رد')
    expect(describeCall({ ...s, answeredAt: 7000 }, 14_000).warning).toBe('')
  })
})

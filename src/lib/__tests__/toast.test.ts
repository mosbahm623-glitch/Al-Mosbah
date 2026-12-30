import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeToast, entriesCount, isFresh, markFresh, showToast, toastSnapshot } from '../core/toast'

const texts = () => toastSnapshot().map((t) => t.text)

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  toastSnapshot().forEach((t) => closeToast(t.id))
  vi.useRealTimers()
})

describe('short messages', () => {
  it('a success goes away by itself, an error stays until it is closed', () => {
    showToast('error', 'غلط')
    vi.advanceTimersByTime(60_000)
    expect(texts()).toEqual(['غلط'])
    closeToast(toastSnapshot()[0].id)
    showToast('approved', 'تم')
    vi.advanceTimersByTime(5_000)
    expect(texts()).toEqual([])
  })
  it('a new answer replaces the old error, and only the last three show', () => {
    showToast('error', 'غلط')
    for (const n of ['1', '2', '3', '4']) showToast('added', n)
    expect(texts()).toEqual(['2', '3', '4'])
  })
  it('a new entry lights up for a while only', () => {
    markFresh('a')
    expect(isFresh('a')).toBe(true)
    vi.advanceTimersByTime(10_000)
    expect(isFresh('a')).toBe(false)
    expect(isFresh('b')).toBe(false)
  })
  it('counts entries the way they are said', () => {
    expect([1, 2, 8, 11, 103].map(entriesCount)).toEqual(['قيد واحد', 'قيدين', '8 قيود', '11 قيد', '103 قيود'])
  })
})

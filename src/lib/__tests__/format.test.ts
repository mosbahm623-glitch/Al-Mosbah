import { describe, expect, it } from 'vitest'
import {
  TYPE_LABEL,
  dateSlashes,
  dateText,
  dayText,
  parseDate,
  money,
  periodText,
  timeText,
  todayISO,
  todayText,
} from '../core/format'

describe('money', () => {
  it('uses latin digits with at most two decimals', () => {
    expect(money(1234.5)).toMatch(/1.?234[.,٫]5/)
    expect(money(0)).toBe('0')
    expect(money(1.239)).toMatch(/1[.,٫]24/)
  })
  it('never shows Arabic-Indic digits', () => {
    expect(money(9876543.21)).not.toMatch(/[٠-٩]/)
  })
})

describe('dateText', () => {
  it('flips ISO to day-month-year', () => {
    expect(dateText('2026-10-30')).toBe('30-10-2026')
  })
})

describe('timeText', () => {
  it('shows Cairo time with ص / م', () => {
    expect(timeText('2026-11-17T13:05:00Z')).toBe('3:05 م')
    expect(timeText('2026-11-17T06:30:00Z')).toBe('8:30 ص')
  })
  it('is empty without a time', () => {
    expect(timeText(undefined)).toBe('')
    expect(timeText('nonsense')).toBe('')
  })
})

describe('periodText', () => {
  it('covers both ends, one end, or neither', () => {
    expect(periodText('2026-10-01', '2026-10-28')).toBe('من 01-10-2026 إلى 28-10-2026')
    expect(periodText('2026-10-01', '')).toBe('من 01-10-2026')
    expect(periodText('', '2026-10-28')).toBe('إلى 28-10-2026')
    expect(periodText('', '')).toBe('كل الفترات')
  })
})

describe('today helpers', () => {
  it('todayISO is YYYY-MM-DD', () => {
    expect(todayISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
  it('todayText is DD-MM-YYYY and is todayISO reversed', () => {
    expect(todayText()).toMatch(/^\d{2}-\d{2}-\d{4}$/)
    expect(todayText()).toBe(dateText(todayISO()))
  })
})

describe('TYPE_LABEL', () => {
  it('names both project types', () => {
    expect(TYPE_LABEL).toEqual({ finishing: 'تشطيب', furnishing: 'فرش' })
  })
})

describe('the date field', () => {
  it('shows and reads day/month/year', () => {
    expect(dateSlashes('2026-12-30')).toBe('30/12/2026')
    expect(['30/12/2026', '5/1/2026', '05-01-2026', '30122026', '٣٠/١٢/٢٠٢٦'].map(parseDate)).toEqual([
      '2026-12-30',
      '2026-01-05',
      '2026-01-05',
      '2026-12-30',
      '2026-12-30',
    ])
  })
  it('refuses what is not a real date', () => {
    expect(['', '30/12', '30/12/26', '31/02/2026', '12/30/2026'].map(parseDate)).toEqual(['', '', '', '', ''])
  })
  it('takes the Cairo day of a moment', () => {
    expect(dayText('2026-12-29T23:30:00+00:00')).toBe('30-12-2026')
  })
})

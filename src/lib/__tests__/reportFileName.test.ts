import { describe, expect, it } from 'vitest'
import { reportFileName } from '../export/reportFileName'

describe('reportFileName', () => {
  it('puts the contractor and the project before the document name', () => {
    expect(reportFileName('تقرير مشروع - 2026-12-05', 'مؤمن محارة', '119')).toBe(
      'مؤمن محارة - 119 - تقرير مشروع - 2026-12-05',
    )
  })
  it('does not repeat the contractor, and skips what is not chosen', () => {
    expect(reportFileName('كشف مقاول مؤمن محارة - 2026-12-05', 'مؤمن محارة')).toBe(
      'مؤمن محارة - كشف مقاول - 2026-12-05',
    )
  })
  it('replaces characters a file name cannot hold', () => {
    expect(reportFileName('تقرير', '', 'فيلا 50/5')).toBe('فيلا 50-5 - تقرير')
  })
})

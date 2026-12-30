import { describe, expect, it } from 'vitest'
import { suggest } from '../core/suggest'

const names = ['FEES', 'أعمال خشب', 'اجهزة كهربائيه', 'اعمال حدادة', 'السلاب', 'خشب', 'مصنعية أعمال']
const find = (typed: string, all = false) => suggest(names, typed, (n) => n, all)

describe('suggest', () => {
  it('leaves only what has the typed letters, closest first', () => {
    expect(find('خشب')).toEqual(['خشب', 'أعمال خشب'])
    expect(find('اعمال')).toEqual(['أعمال خشب', 'اعمال حدادة', 'مصنعية أعمال'])
    expect(find('زز')).toEqual([])
  })
  it('ignores the way a letter is written, and the order of the words', () => {
    expect(find('أجهزه كهربائية')).toEqual(['اجهزة كهربائيه'])
    expect(find('حداده اعمال')).toEqual(['اعمال حدادة'])
    expect(find('fees')).toEqual(['FEES'])
  })
  it('shows everything for an empty field, and the old value first when a field is just opened', () => {
    expect(find('  ')).toEqual(names)
    expect(find('السلاب', true)).toEqual(['السلاب', ...names.filter((n) => n !== 'السلاب')])
  })
})

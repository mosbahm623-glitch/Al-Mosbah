import { describe, expect, it } from 'vitest'
import { placeList } from '../useFloatingList'

const area = { top: 0, bottom: 800 }

describe('placeList', () => {
  it('opens under the field when it fits, even with more room above', () => {
    expect(placeList({ top: 450, bottom: 490 }, area, 250)).toEqual({ up: false, maxHeight: 298 })
  })
  it('opens over the field when it does not fit under it', () => {
    expect(placeList({ top: 600, bottom: 640 }, area, 250)).toEqual({ up: true, maxHeight: 588 })
  })
  it('stays under the field when there is even less room above, and is made shorter', () => {
    expect(placeList({ top: 100, bottom: 140 }, { top: 0, bottom: 350 }, 300)).toEqual({ up: false, maxHeight: 198 })
  })
})

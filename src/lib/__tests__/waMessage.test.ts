import { describe, expect, it } from 'vitest'
import { receivedTotal, waPhone } from '../whatsapp/message'

describe('waPhone', () => {
  it('accepts the ways an Egyptian mobile is written', () => {
    for (const v of ['01012345678', '+20 101 234 5678', '00201012345678', '٠١٠١٢٣٤٥٦٧٨'])
      expect(waPhone(v)).toBe('201012345678')
  })
  it('refuses anything else', () => {
    for (const v of ['', '0223456789', '010123', '01312345678']) expect(waPhone(v)).toBeNull()
  })
})

describe('receivedTotal', () => {
  it('takes off what is still owed', () => {
    const entries = [{ amount: 100000 }]
    expect(receivedTotal(entries, [{ kind: 'due', amount: 40000 }])).toBe(60000)
    expect(
      receivedTotal(entries, [
        { kind: 'due', amount: 40000 },
        { kind: 'payment', amount: 40000 },
      ]),
    ).toBe(100000)
  })
  it('does not add payments on top of the entries', () => {
    expect(receivedTotal([{ amount: 500 }], [{ kind: 'payment', amount: 100 }])).toBe(500)
  })
})

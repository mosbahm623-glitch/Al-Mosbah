import { dateText, money } from '../core/format'
import { toCents } from '../core/money'

/** An Egyptian mobile as WhatsApp wants it (201XXXXXXXXX). Null when it is not one. Arabic digits are accepted. */
export function waPhone(input: string): string | null {
  const digits = input.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[\s\-()+]/g, '')
  const m = /^(?:0020|20|0)?(1[0125]\d{8})$/.exec(digits)
  return m ? `20${m[1]}` : null
}

export const waLink = (phone: string, text: string) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`

const LINE = '━━━━━━━━━━━━━━'

/** What the contractor really received in a project: his approved entries, less what is still owed to him. */
export function receivedTotal(entries: { amount: number }[], txns: { kind: string; amount: number }[]) {
  const spent = entries.reduce((s, e) => s + toCents(e.amount), 0)
  const owed = txns.reduce((s, t) => s + (t.kind === 'due' ? 1 : -1) * toCents(t.amount), 0)
  return (spent - Math.max(0, owed)) / 100
}

export const contractorMessage = (m: { name: string; amount: number; project: string; date: string; total: number }) =>
  [
    '✅ *تم اعتماد دفعة مالية بنجاح*',
    '',
    `أ/ ${m.name}`,
    '',
    `💰 *قيمة الدفعة:* ${money(m.amount)} ج.م`,
    `🏠 *المشروع:* ${m.project}`,
    `📅 *التاريخ:* ${dateText(m.date)}`,
    '',
    LINE,
    '📊 *إجمالي ما استلمته بالمشروع*',
    `*${money(m.total)} ج.م*`,
    LINE,
    '',
    '*Legacy Fine Touch*',
  ].join('\n')

export const custodyMessage = (m: { name: string; amount: number; date: string; balance: number }) =>
  [
    '✅ *تم اعتماد دفعة عهدة بنجاح*',
    '',
    `أ/ ${m.name}`,
    '',
    `💰 *قيمة الدفعة:* ${money(m.amount)} ج.م`,
    `📅 *التاريخ:* ${dateText(m.date)}`,
    '',
    LINE,
    '👛 *رصيد عهدتك الحالي*',
    `*${money(m.balance)} ج.م*`,
    LINE,
    '',
    '*Legacy Fine Touch*',
  ].join('\n')

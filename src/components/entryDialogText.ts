import type { SaveError } from '../lib/offline/entrySave'
import type { Entry } from '../lib/entries/entryTypes'
import { isRefund } from '../lib/entries/entryKind'

/** The kinds the form offers. A refund is saved as an expense with a negative amount. */
export const KINDS = [
  { value: 'expense', label: 'مصروف' },
  { value: 'refund', label: 'مرتجع' },
  { value: 'income', label: 'وارد' },
] as const

/** What the person reads when saving fails, by reason. */
export const SAVE_ERRORS: Record<Exclude<SaveError, 'changed'>, string> = {
  category: 'اختار البند',
  item: 'اكتب البيان',
  income: 'اكتب بيان الوارد',
  amount: 'المبلغ لازم يكون أكبر من صفر',
  project: 'اختار المشروع',
  contractor: 'ما قدرناش نحفظ اسم المقاول، جرّب تاني',
  'contractor-choice': 'اختار المقاول، أو علّم على «بدون مقاول»',
  photo: 'ضيف صورة الفاتورة (أو سكرين شوت التحويل)، أو علّم على «بدون فاتورة»',
  bank: 'ما قدرناش نحفظ اسم البنك، جرّب تاني',
  pending: 'فيه طلب على القيد ده مستني موافقة الأدمن',
  'bank-required': 'اختار البنك',
  'bank-denied': 'البنك ده مش من البنوك المسموحة ليك. اختار من القايمة أو كلّم الأدمن',
  reason: 'اكتب سبب التعديل',
  'offline-edit': 'مفيش نت دلوقتي. التعديل محتاج اتصال، جرّب لما النت يرجع',
  failed: 'القيد ما اتحفظش، جرّب تاني',
  device: 'ما قدرناش نحفظ القيد على الجهاز',
}

export const CHANGED =
  'القيد ده اتغيّر (أو اتمسح) من حد تاني من وقت ما فتحته. اقفل النافذة وافتحه تاني عشان تشوف آخر نسخة وبعدين عدّل.'

/** The save button: `status` is that of the entry being edited, and undefined for a new one. */
export function submitLabel(saving: boolean, status: string | undefined, isAdmin: boolean) {
  if (saving) return 'جارٍ الحفظ...'
  if (!status) return 'حفظ القيد'
  if (isAdmin) return 'حفظ التعديل'
  return status === 'approved' ? 'إرسال طلب التعديل' : 'حفظ وإعادة إرسال'
}

/** The dialog heading: an entry being edited, a new one from a custody (expense or refund), or a plain new entry. */
export function dialogTitle(seq: number | null, fromAdvance: boolean, refund: boolean) {
  if (seq !== null) return `تعديل القيد #${seq}`
  if (!fromAdvance) return 'قيد جديد'
  return refund ? 'مرتجع من العهدة' : 'مصروف من العهدة'
}

/** The kind the form opens on: the entry's own, or a refund when opened from the refund button. */
export function startKind(entry: Entry | undefined, refund: boolean): 'income' | 'expense' | 'refund' {
  if (entry) return isRefund(entry) ? 'refund' : entry.kind
  return refund ? 'refund' : 'expense'
}

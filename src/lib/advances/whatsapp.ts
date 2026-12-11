import { supabase } from '../supabase'
import { advanceBalance, fetchAdvancePhone, fetchAdvanceSummaries } from './advances'

/**
 * Sending the WhatsApp message after the admin approves a custody payment.
 * Stays OFF until the template is approved by Meta and a payment method is set there; flip it on after a test on the
 * admin's own number.
 */
const WHATSAPP_PAYMENT_NOTICE_ENABLED = false

const amountText = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n)

/**
 * Tells the custody holder (engineer) that a payment reached him and how much is left with him.
 * Never throws: a failed message must not block the approval. Returns true when WhatsApp accepted it.
 */
export async function notifyCustodyPayment(advanceId: string, amount: number): Promise<boolean> {
  if (!WHATSAPP_PAYMENT_NOTICE_ENABLED) return false
  try {
    const [{ data: phoneRow }, { data: sums }] = await Promise.all([
      fetchAdvancePhone(advanceId),
      fetchAdvanceSummaries(),
    ])
    const phone = phoneRow?.holder_phone
    const adv = sums?.find((a) => a.id === advanceId)
    if (!phone || !adv) return false
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean }>('send-whatsapp', {
      body: {
        template: 'custody_payment_received',
        to: phone,
        params: [adv.holder_name, amountText(amount), amountText(advanceBalance(adv))],
      },
    })
    return !error && data?.ok === true
  } catch {
    return false
  }
}

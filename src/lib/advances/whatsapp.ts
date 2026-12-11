import { supabase } from '../supabase'
import { STATUS } from '../core/status'
import { advanceBalance, fetchAdvanceSummaries } from './advances'

const amountText = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n)

/**
 * Sends the approved WhatsApp template to the custody holder (engineer): the payment that reached him and what is
 * left with him. The number is the one on the custody (holder_phone), or the one saved by the old WhatsApp card.
 * Never throws. Returns true only when WhatsApp accepted the message; anything else lets the old manual card show.
 */
export async function sendCustodyNotice(installmentId: string): Promise<boolean> {
  try {
    const { data: inst } = await supabase
      .from('advance_installments')
      .select('advance_id,amount,status')
      .eq('id', installmentId)
      .maybeSingle()
    if (!inst || inst.status !== STATUS.approved) return false
    const [{ data: adv }, { data: contact }, sums] = await Promise.all([
      supabase.from('advances').select('holder_phone').eq('id', inst.advance_id).maybeSingle(),
      supabase.from('advance_contacts').select('phone').eq('advance_id', inst.advance_id).maybeSingle(),
      fetchAdvanceSummaries(),
    ])
    const phone = adv?.holder_phone || contact?.phone
    const summary = sums.data?.find((a) => a.id === inst.advance_id)
    if (!phone || !summary) return false
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean }>('send-whatsapp', {
      body: {
        template: 'custody_payment_received',
        to: phone,
        params: [summary.holder_name, amountText(inst.amount), amountText(advanceBalance(summary))],
      },
    })
    return !error && data?.ok === true
  } catch {
    return false
  }
}

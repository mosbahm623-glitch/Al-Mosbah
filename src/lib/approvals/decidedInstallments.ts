import { supabase } from '../supabase'

export type DecidedInstallment = {
  id: string
  pay_no: string | null
  amount: number
  paid_on: string
  status: string
  decided_at: string
  advance: { holder_name: string } | null
  bank: { name: string } | null
  creator: { full_name: string | null } | null
  decider: { full_name: string | null } | null
}

/** Custody payments approved or rejected on one day (the day report shows them next to the entries). Null on failure. */
export async function fetchInstallmentsDecidedOn(day: string) {
  const from = new Date(`${day}T00:00:00`)
  const to = new Date(from)
  to.setDate(to.getDate() + 1)
  const { data, error } = await supabase
    .from('advance_installments')
    .select(
      'id,pay_no,amount,paid_on,status,decided_at,advance:advances(holder_name),bank:bank_accounts(name),creator:profiles!advance_installments_created_by_fkey(full_name),decider:profiles!advance_installments_decided_by_fkey(full_name)',
    )
    .in('status', ['approved', 'rejected'])
    .gte('decided_at', from.toISOString())
    .lt('decided_at', to.toISOString())
    .order('decided_at')
    .returns<DecidedInstallment[]>()
  return error || !data ? null : data
}

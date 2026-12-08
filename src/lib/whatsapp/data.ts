import { advanceBalance, fetchAdvanceSummaries } from '../advances/advances'
import { fetchPaged } from '../core/paged'
import { STATUS } from '../core/status'
import { supabase } from '../supabase'
import { contractorMessage, custodyMessage, receivedTotal } from './message'
import type { Offer } from '../core/whatsappOffer'

export type Ready = { owner: 'contractor' | 'advance'; ownerId: string; name: string; text: string; phone: string }

/** Admin only. */
export async function savePhone(owner: Ready['owner'], id: string, phone: string) {
  const { error } =
    owner === 'contractor'
      ? await supabase.from('contractor_contacts').upsert({ contractor_id: id, phone })
      : await supabase.from('advance_contacts').upsert({ advance_id: id, phone })
  return !error
}

type EntryRow = {
  amount: number
  entry_date: string
  kind: string
  status: string
  contractor_id: string | null
  project_id: string
  contractor: { name: string } | null
  project: { name: string } | null
}

async function contractorOffer(id: string): Promise<Ready | null> {
  const { data } = await supabase
    .from('entries')
    .select(
      'amount,entry_date,kind,status,contractor_id,project_id,contractor:contractors(name),project:projects(name)',
    )
    .eq('id', id)
    .maybeSingle()
  const e = data as unknown as EntryRow | null
  // money paid to a contractor only: not income, not a refund, not an entry still waiting
  if (!e?.contractor_id || e.kind !== 'expense' || e.status !== STATUS.approved || e.amount <= 0) return null
  const contractor = e.contractor_id
  const [entries, txns, contact] = await Promise.all([
    fetchPaged<{ amount: number }>((a, b) =>
      supabase
        .from('entries')
        .select('amount')
        .eq('contractor_id', contractor)
        .eq('project_id', e.project_id)
        .eq('kind', 'expense')
        .eq('status', STATUS.approved)
        .order('id')
        .range(a, b)
        .returns<{ amount: number }[]>(),
    ),
    fetchPaged<{ kind: string; amount: number }>((a, b) =>
      supabase
        .from('contractor_transactions')
        .select('kind,amount')
        .eq('contractor_id', contractor)
        .eq('project_id', e.project_id)
        .order('id')
        .range(a, b)
        .returns<{ kind: string; amount: number }[]>(),
    ),
    supabase.from('contractor_contacts').select('phone').eq('contractor_id', contractor).maybeSingle(),
  ])
  // a wrong total must never reach the contractor
  if (!entries || !txns || contact.error) throw new Error('load failed')
  const name = e.contractor?.name ?? ''
  const text = contractorMessage({
    name,
    amount: e.amount,
    project: e.project?.name ?? '',
    date: e.entry_date,
    total: receivedTotal(entries, txns),
  })
  return { owner: 'contractor', ownerId: contractor, name, text, phone: contact.data?.phone ?? '' }
}

type InstallmentRow = { advance_id: string; amount: number; paid_on: string; status: string }

async function custodyOffer(id: string): Promise<Ready | null> {
  const { data } = await supabase
    .from('advance_installments')
    .select('advance_id,amount,paid_on,status')
    .eq('id', id)
    .maybeSingle()
  const i = data as unknown as InstallmentRow | null
  if (!i || i.status !== STATUS.approved) return null
  const [all, contact] = await Promise.all([
    fetchAdvanceSummaries(),
    supabase.from('advance_contacts').select('phone').eq('advance_id', i.advance_id).maybeSingle(),
  ])
  const a = all.data?.find((x) => x.id === i.advance_id)
  if (!a || contact.error) throw new Error('load failed')
  const text = custodyMessage({
    name: a.holder_name,
    amount: i.amount,
    date: i.paid_on,
    balance: advanceBalance(a),
  })
  return { owner: 'advance', ownerId: i.advance_id, name: a.holder_name, text, phone: contact.data?.phone ?? '' }
}

/** The message that fits an approved payment, or null when none does. Throws when its figures cannot be loaded. */
export const prepare = (o: Offer) => (o.kind === 'entry' ? contractorOffer(o.id) : custodyOffer(o.id))

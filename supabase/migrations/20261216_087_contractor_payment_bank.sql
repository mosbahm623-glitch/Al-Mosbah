-- A contractor payment may say which bank the money left from, so the bank balance follows it
-- without a second expense entry. Empty (the default, and every old row) changes no bank.
alter table public.contractor_transactions add column bank_id uuid references public.bank_accounts (id);
alter table public.contractor_transactions
  add constraint contractor_payment_bank check (bank_id is null or kind = 'payment');
create index contractor_transactions_bank_id_idx on public.contractor_transactions (bank_id);

-- same rule as entries: an owner may only pick a bank from his own list
create function private.contractor_txn_bank_access()
 returns trigger language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null or new.bank_id is null or (tg_op = 'UPDATE' and new.bank_id is not distinct from old.bank_id) then
    return new;
  end if;
  if exists (select 1 from public.profiles where id = uid and role = 'owner')
     and not exists (select 1 from public.user_bank_access where user_id = uid and bank_id = new.bank_id) then
    raise exception 'bank not allowed' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger contractor_txn_bank_access before insert or update on public.contractor_transactions
  for each row execute function private.contractor_txn_bank_access();

create or replace function public.bank_summaries()
 returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(r order by r.name), '[]'::jsonb)
  from (
    select
      b.id, b.name, b.logo, b.opening_balance,
      coalesce((select sum(e.amount) from private.counted_entries e where e.bank_id = b.id and e.kind = 'income'
                and (b.balance_from is null or e.entry_date >= b.balance_from)), 0) as income,
      coalesce((select sum(e.amount) from private.counted_entries e where e.bank_id = b.id and e.kind = 'expense'
                and (b.balance_from is null or e.entry_date >= b.balance_from)), 0)
        + coalesce((select sum(i.amount) from private.counted_installments i where i.bank_id = b.id
                and (b.balance_from is null or i.paid_on >= b.balance_from)), 0)
        + coalesce((select sum(c.amount) from public.contractor_transactions c where c.bank_id = b.id
                and c.kind = 'payment' and (b.balance_from is null or c.txn_date >= b.balance_from)), 0) as expenses,
      coalesce((select sum(t.amount) from public.bank_transfers t where t.to_bank = b.id
                and (b.balance_from is null or t.transfer_date >= b.balance_from)), 0) as transfers_in,
      coalesce((select sum(t.amount) from public.bank_transfers t where t.from_bank = b.id
                and (b.balance_from is null or t.transfer_date >= b.balance_from)), 0) as transfers_out
    from public.bank_accounts b
  ) r
  where private.can_view('banks');
$$;

create or replace function public.bank_movements(p_bank uuid)
 returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(r order by r.entry_date, r.seq nulls last, r.created_at), '[]'::jsonb)
  from (
    select
      e.id, e.seq, e.kind, e.entry_date, e.category, e.item, e.notes, e.amount,
      p.id as project_id, p.name as project_name, c.name as contractor, e.created_at
    from private.counted_entries e
    join public.projects p on p.id = e.project_id
    left join public.contractors c on c.id = e.contractor_id
    where e.bank_id = p_bank
      and e.entry_date >= coalesce((select b.balance_from from public.bank_accounts b where b.id = p_bank), date '0001-01-01')
    union all
    select
      i.id, null::bigint, 'expense', i.paid_on, 'دفعة عهدة', a.holder_name, null::text, i.amount,
      null::uuid, 'عهد', null::text, i.created_at
    from private.counted_installments i
    join public.advances a on a.id = i.advance_id
    where i.bank_id = p_bank
      and i.paid_on >= coalesce((select b.balance_from from public.bank_accounts b where b.id = p_bank), date '0001-01-01')
    union all
    select
      x.id, null::bigint, 'expense', x.txn_date, 'دفعة مقاول', k.name, x.notes, x.amount,
      p.id, coalesce(p.name, 'من غير مشروع'), k.name, x.created_at
    from public.contractor_transactions x
    join public.contractors k on k.id = x.contractor_id
    left join public.projects p on p.id = x.project_id
    where x.bank_id = p_bank and x.kind = 'payment'
      and x.txn_date >= coalesce((select b.balance_from from public.bank_accounts b where b.id = p_bank), date '0001-01-01')
    union all
    select
      t.id, null::bigint,
      case when t.to_bank = p_bank then 'transfer_in' else 'transfer_out' end,
      t.transfer_date, 'تحويل بين بنوك',
      case when t.to_bank = p_bank then 'تحويل من ' || fb.name else 'تحويل إلى ' || tb.name end,
      t.notes, t.amount, null::uuid, 'تحويل بين بنوك', null::text, t.created_at
    from public.bank_transfers t
    join public.bank_accounts fb on fb.id = t.from_bank
    join public.bank_accounts tb on tb.id = t.to_bank
    where (t.from_bank = p_bank or t.to_bank = p_bank)
      and t.transfer_date >= coalesce((select b.balance_from from public.bank_accounts b where b.id = p_bank), date '0001-01-01')
  ) r
  where private.can_view('banks');
$$;

-- A contractor payment with a bank lowers that bank; without one nothing changes; a due may not carry a bank.
begin;
select set_config('request.jwt.claims', json_build_object('sub',(select id from public.profiles where role = 'admin' limit 1),'role','authenticated')::text, true);
create temp table ids as select gen_random_uuid() bank, gen_random_uuid() con;
insert into public.bank_accounts(id, name, opening_balance) select bank, '__CPB', 1000 from ids;
insert into public.contractors(id, name) select con, '__CPB' from ids;
insert into public.contractor_transactions(contractor_id, kind, amount) select con, 'payment', 50 from ids;
insert into public.contractor_transactions(contractor_id, kind, amount, bank_id) select con, 'payment', 300, bank from ids;
create temp table res(k text, got text, expected text);
insert into res select 'bank_expenses', (b->>'expenses')::numeric::int::text, '300'
  from jsonb_array_elements(public.bank_summaries()) b, ids where b->>'id' = ids.bank::text;
insert into res select 'bank_movements', jsonb_array_length(public.bank_movements(bank))::text, '1' from ids;
do $$ begin
  insert into public.contractor_transactions(contractor_id, kind, amount, bank_id) select con, 'due', 1, bank from ids;
  insert into res values ('due_with_bank', 'accepted', 'refused');
exception when check_violation then insert into res values ('due_with_bank', 'refused', 'refused');
end $$;
select k, got, expected, case when got = expected then 'ok' else 'FAIL' end from res;
rollback;

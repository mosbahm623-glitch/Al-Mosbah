-- رقم الدفعة بيتحط أول ما الدفعة تتسجّل (زي قيود المصروفات)، مش وقت الاعتماد، عشان يظهر في شاشة الموافقات.
-- الدفعة المرفوضة بتحتفظ برقمها (زي القيد المرفوض).
create or replace function private.installment_assign_no()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare y integer; n integer;
begin
  if tg_op = 'INSERT' then
    new.pay_no := null;
  else
    new.pay_no := old.pay_no;
  end if;
  if new.pay_no is null then
    y := extract(year from now() at time zone 'Africa/Cairo')::int;
    insert into public.advance_pay_counters as c (year, last) values (y, 1)
      on conflict (year) do update set last = c.last + 1
      returning c.last into n;
    if n > 9999 then raise exception 'advance payment numbers of % are used up (9999)', y; end if;
    new.pay_no := 'AD-' || y || '-' || lpad(n::text, 4, '0');
  end if;
  return new;
end;
$$;
revoke all on function private.installment_assign_no() from public, anon, authenticated;

-- الدفعات اللي لسه من غير رقم (المعلقة والمرفوضة) تاخد رقمها
alter table public.advance_installments disable trigger user;
do $$
declare y integer := extract(year from now() at time zone 'Africa/Cairo')::int; r record; n integer;
begin
  for r in select id from public.advance_installments where pay_no is null order by created_at, id loop
    insert into public.advance_pay_counters as c (year, last) values (y, 1)
      on conflict (year) do update set last = c.last + 1
      returning c.last into n;
    update public.advance_installments set pay_no = 'AD-' || y || '-' || lpad(n::text, 4, '0') where id = r.id;
  end loop;
end $$;
alter table public.advance_installments enable trigger user;

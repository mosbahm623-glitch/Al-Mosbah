-- رقم قيد منفصل لكل دفعة بتتدفع لصاحب عهدة: ع-2026-0001، بعيد عن ترقيم قيود المصروفات.
-- الرقم بيتحط وقت اعتماد الدفعة، وبعدها ما بيتغيرش. الدفعة المعلقة أو المرفوضة ما بتاخدش رقم.
create table public.advance_pay_counters (
  year integer primary key,
  last integer not null default 0
);
alter table public.advance_pay_counters enable row level security;

alter table public.advance_installments add column pay_no text;
create unique index advance_installments_pay_no_key on public.advance_installments (pay_no) where pay_no is not null;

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
  if new.status = 'approved' and new.pay_no is null then
    y := extract(year from now() at time zone 'Africa/Cairo')::int;
    insert into public.advance_pay_counters as c (year, last) values (y, 1)
      on conflict (year) do update set last = c.last + 1
      returning c.last into n;
    if n > 9999 then raise exception 'advance payment numbers of % are used up (9999)', y; end if;
    new.pay_no := 'ع-' || y || '-' || lpad(n::text, 4, '0');
  end if;
  return new;
end;
$$;
revoke all on function private.installment_assign_no() from public, anon, authenticated;

-- ترقيم الدفعات المعتمدة القديمة بترتيب تاريخ الدفع
alter table public.advance_installments disable trigger user;
with o as (
  select id,
         extract(year from paid_on)::int y,
         row_number() over (partition by extract(year from paid_on) order by paid_on, created_at, id) rn
  from public.advance_installments
  where status = 'approved'
)
update public.advance_installments i
   set pay_no = 'ع-' || o.y || '-' || lpad(o.rn::text, 4, '0')
  from o
 where o.id = i.id;
insert into public.advance_pay_counters (year, last)
  select extract(year from paid_on)::int, count(*)
  from public.advance_installments
  where status = 'approved'
  group by 1;
alter table public.advance_installments enable trigger user;

-- اسمه بيجي بعد installment_approval_flow أبجديًا، فالحالة بتكون اتحددت قبل الترقيم
create trigger installment_assign_no
  before insert or update on public.advance_installments
  for each row execute function private.installment_assign_no();

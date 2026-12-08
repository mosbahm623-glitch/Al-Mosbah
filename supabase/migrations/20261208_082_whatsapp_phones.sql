-- أرقام واتساب المقاولين وأصحاب العهد (للإرسال اليدوي من التطبيق). الأدمن بس يشوفها ويعدّلها.
create table public.contractor_contacts (
  contractor_id uuid primary key references public.contractors (id) on delete cascade,
  phone text not null check (phone ~ '^20(10|11|12|15)[0-9]{8}$')
);
create table public.advance_contacts (
  advance_id uuid primary key references public.advances (id) on delete cascade,
  phone text not null check (phone ~ '^20(10|11|12|15)[0-9]{8}$')
);
alter table public.contractor_contacts enable row level security;
alter table public.advance_contacts enable row level security;
create policy contractor_contacts_admin on public.contractor_contacts for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy advance_contacts_admin on public.advance_contacts for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
revoke all on public.contractor_contacts, public.advance_contacts from anon;

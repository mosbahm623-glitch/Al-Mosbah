-- سجل رسائل الواتساب اللي بتتبعت تلقائي وحالة كل واحدة (اتبعتت / وصلت / اتقرأت / فشلت).
-- الدالتين send-whatsapp و whatsapp-webhook بيكتبوا فيه بصلاحية الخدمة، والأدمن بس يقرا.
create table public.whatsapp_messages (
  message_id text primary key,
  template text not null,
  to_phone text not null,
  status text not null default 'accepted' check (status in ('accepted', 'sent', 'delivered', 'read', 'failed')),
  error text,
  sent_at timestamptz not null default now(),
  delivered_at timestamptz,
  read_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.whatsapp_messages enable row level security;
create policy whatsapp_messages_admin_read on public.whatsapp_messages for select to authenticated
  using ((select private.is_admin()));
revoke all on public.whatsapp_messages from anon;
revoke insert, update, delete on public.whatsapp_messages from authenticated;

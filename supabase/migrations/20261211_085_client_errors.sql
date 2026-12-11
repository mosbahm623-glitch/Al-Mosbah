-- سجل أخطاء التطبيق: لما صفحة تقع عند أي مستخدم بتتسجّل هنا، والأدمن بيوصله إشعار (وعلى الموبايل) بدل ما يعرف بالصدفة.
-- التسجيل بيتم من دالة log_client_error بس، والأدمن بس هو اللي يقرا الجدول.

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check
  check (kind in ('low_balance', 'test', 'pending_entry', 'advance_low', 'rejected', 'app_error'));

create table public.client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete set null,
  route text,
  message text not null,
  stack text,
  app_version text
);
create index client_errors_created_idx on public.client_errors (created_at desc);
alter table public.client_errors enable row level security;
create policy client_errors_admin_read on public.client_errors for select to authenticated
  using ((select private.is_admin()));
revoke all on public.client_errors from anon;
revoke insert, update, delete on public.client_errors from authenticated;

-- بتسجّل الخطأ (من غير تكرار نفس الرسالة من نفس الشخص خلال 10 دقايق، وبحد 20 في الساعة) وتبلّغ الأدمن مرة في الساعة لكل رسالة
create function public.log_client_error(p_message text, p_stack text, p_route text, p_version text)
returns void language plpgsql security definer set search_path to '' as $$
declare
  uid uuid := (select auth.uid());
  msg text := left(coalesce(nullif(trim(p_message), ''), 'خطأ غير معروف'), 500);
  who text;
begin
  if uid is null then
    return;
  end if;
  if exists (select 1 from public.client_errors where user_id = uid and message = msg and created_at > now() - interval '10 minutes')
     or (select count(*) from public.client_errors where user_id = uid and created_at > now() - interval '1 hour') >= 20 then
    return;
  end if;
  insert into public.client_errors (user_id, route, message, stack, app_version)
  values (uid, left(p_route, 200), msg, left(p_stack, 4000), left(p_version, 60));

  select coalesce(full_name, email, 'مستخدم') into who from public.profiles where id = uid;
  insert into public.notifications (user_id, kind, title, body, url)
  select a.id, 'app_error', 'التطبيق وقع عند ' || coalesce(who, 'مستخدم'),
         left(msg, 200) || coalesce(' (' || nullif(p_route, '') || ')', ''), '#/notifications'
  from public.profiles a
  where a.role = 'admin' and a.is_active
    and not exists (
      select 1 from public.notifications n
      where n.user_id = a.id and n.kind = 'app_error' and n.created_at > now() - interval '1 hour'
        and n.body = left(msg, 200) || coalesce(' (' || nullif(p_route, '') || ')', '')
    );
end;
$$;
revoke execute on function public.log_client_error(text, text, text, text) from public, anon;
grant execute on function public.log_client_error(text, text, text, text) to authenticated;

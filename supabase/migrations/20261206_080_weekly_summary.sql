-- ملخص الأسبوع: صفحة جوه التطبيق (مصروف الأسبوع، أكتر المشاريع صرفاً، رصيد البنوك، العهد المنخفضة، القيود المعلقة)
-- وتذكير كل خميس على الموبايل بيفتح الصفحة. الأدمن يحدّد مين يوصله التذكير (هو / المالك).
-- التذكير بيتبعت من workflow على GitHub Actions (private.send_weekly_summary_reminder)، مفيش pg_cron في المشروع.

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check
  check (kind in ('low_balance', 'test', 'pending_entry', 'advance_low', 'rejected', 'weekly_summary'));

-- صف واحد: التذكير شغّال ولا لأ، ويوصل لمين
create table private.weekly_summary_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default true,
  to_admin boolean not null default true,
  to_owner boolean not null default false
);
alter table private.weekly_summary_settings enable row level security;
insert into private.weekly_summary_settings default values;

create function public.weekly_summary_settings()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not (select private.is_admin()) then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return (select jsonb_build_object('enabled', s.enabled, 'to_admin', s.to_admin, 'to_owner', s.to_owner)
          from private.weekly_summary_settings s);
end;
$$;

create function public.save_weekly_summary_settings(p_enabled boolean, p_admin boolean, p_owner boolean)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not (select private.is_admin()) then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_enabled and not (p_admin or p_owner) then
    raise exception 'pick a recipient' using errcode = '22023';
  end if;
  update private.weekly_summary_settings set enabled = p_enabled, to_admin = p_admin, to_owner = p_owner;
end;
$$;

-- العهد المفتوحة اللي رصيدها بالسالب أو تحت الحد اللي الأدمن حدده في إعدادات التنبيه (للأدمن والمالك)
create function public.weekly_low_advances()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not (select private.is_staff()) then
    raise exception 'staff only' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('holder_name', x.holder_name, 'balance', x.bal, 'threshold', x.threshold)
                     order by x.bal, x.holder_name)
    from (
      select a.holder_name, private.advance_balance(a.id) as bal, s.threshold
      from public.advances a
      left join private.advance_alerts s on s.advance_id = a.id and s.enabled
      where a.status = 'open'
    ) x
    where x.bal < 0 or (x.threshold is not null and x.bal < x.threshold)
  ), '[]'::jsonb);
end;
$$;

-- التذكير: بيتنادى من GitHub Actions بالاتصال المباشر بقاعدة البيانات (مش من التطبيق)
create function private.send_weekly_summary_reminder()
returns integer language plpgsql security definer set search_path to '' as $$
declare
  cfg record;
  today date := (now() at time zone 'Africa/Cairo')::date;
  v_spent numeric;
  v_pending integer;
  v_low integer;
  v_sent integer := 0;
begin
  select * into cfg from private.weekly_summary_settings;
  if not cfg.enabled then return 0; end if;

  select coalesce(sum(amount), 0) into v_spent
  from private.counted_entries
  where kind = 'expense' and entry_date between today - 6 and today;

  select count(*) into v_pending from public.entries where status = 'pending';

  select count(*) into v_low
  from public.advances a
  left join private.advance_alerts s on s.advance_id = a.id and s.enabled
  where a.status = 'open'
    and (private.advance_balance(a.id) < 0
         or (s.advance_id is not null and private.advance_balance(a.id) < s.threshold));

  insert into public.notifications (user_id, kind, title, body, url)
  select p.id, 'weekly_summary', 'ملخص الأسبوع جاهز',
         'مصروف الأسبوع ' || to_char(v_spent, 'FM999,999,999') || ' ج.م'
           || E'\n' || v_pending || ' قيد معلّق'
           || E'\n' || v_low || ' عهدة منخفضة',
         '#/weekly-summary'
  from public.profiles p
  where p.is_active
    and ((p.role = 'admin' and cfg.to_admin) or (p.role = 'owner' and cfg.to_owner));
  get diagnostics v_sent = row_count;
  return v_sent;
end;
$$;

revoke execute on function public.weekly_summary_settings() from public, anon;
revoke execute on function public.save_weekly_summary_settings(boolean, boolean, boolean) from public, anon;
revoke execute on function public.weekly_low_advances() from public, anon;
grant execute on function public.weekly_summary_settings() to authenticated;
grant execute on function public.save_weekly_summary_settings(boolean, boolean, boolean) to authenticated;
grant execute on function public.weekly_low_advances() to authenticated;
revoke execute on function private.send_weekly_summary_reminder() from public, anon, authenticated;

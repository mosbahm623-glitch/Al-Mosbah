-- إصلاح migration 080: حفظ إعدادات التذكير كان بيفشل لأن Supabase بيرفض UPDATE من غير WHERE.
create or replace function public.save_weekly_summary_settings(p_enabled boolean, p_admin boolean, p_owner boolean)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not (select private.is_admin()) then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_enabled and not (p_admin or p_owner) then
    raise exception 'pick a recipient' using errcode = '22023';
  end if;
  update private.weekly_summary_settings set enabled = p_enabled, to_admin = p_admin, to_owner = p_owner where id;
end;
$$;

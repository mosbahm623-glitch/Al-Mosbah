-- التسجيل بالصوت بقى مفتاح لكل مستخدم: مقفول للكل في الأول، والأدمن بس هو اللي بيفتحه (الأدمن نفسه دايمًا مفتوح له).
alter table public.profiles add column voice_enabled boolean not null default false;

-- the owner may edit other profiles, so the policy alone is not enough: only the admin turns this on or off
create function private.protect_voice_switch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.voice_enabled is distinct from old.voice_enabled
    and (select auth.uid()) is not null and not (select private.is_admin()) then
    raise exception 'only the admin sets voice entry' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function private.protect_voice_switch() from public, anon, authenticated;
create trigger protect_voice_switch before update on public.profiles
  for each row execute function private.protect_voice_switch();

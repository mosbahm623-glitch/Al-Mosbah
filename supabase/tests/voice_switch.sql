-- Integration test (migration 076): only the admin turns voice entry on or off. ALWAYS rolls back.
begin;
create temp table res (k text, got text, expected text);
grant all on res to authenticated, anon;
create function pg_temp.chk(k text, got text, expected text) returns void language sql as
$f$ insert into res values (k, got, expected) $f$;
grant execute on function pg_temp.chk(text, text, text) to authenticated, anon;
create function pg_temp.try(q text) returns text language plpgsql as
$f$ declare n bigint; begin execute q; get diagnostics n = row_count; return n::text;
exception when others then return 'denied'; end $f$;
grant execute on function pg_temp.try(text) to authenticated, anon;

insert into private.allowed_emails(email) values ('vo@t.local'), ('vu@t.local');
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-0000000000a7','00000000-0000-0000-0000-000000000000','authenticated','authenticated','vo@t.local'),
  ('00000000-0000-0000-0000-0000000000b7','00000000-0000-0000-0000-000000000000','authenticated','authenticated','vu@t.local');
update public.profiles set is_active = true where email in ('vo@t.local','vu@t.local');
update public.profiles set role = 'owner' where email = 'vo@t.local';

create temp table ids (admin uuid);
grant all on ids to authenticated;
insert into ids (admin) select id from public.profiles where role = 'admin' limit 1;
select pg_temp.chk('off_by_default',
  (select count(*)::text from public.profiles where email like 'v_@t.local' and voice_enabled), '0');

select set_config('role','authenticated',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000a7","role":"authenticated"}', true);
select pg_temp.chk('owner_cannot_open_his_own',
  pg_temp.try($q$update public.profiles set voice_enabled = true where id = '00000000-0000-0000-0000-0000000000a7'$q$), 'denied');
select pg_temp.chk('owner_cannot_open_another',
  pg_temp.try($q$update public.profiles set voice_enabled = true where id = '00000000-0000-0000-0000-0000000000b7'$q$), 'denied');

select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000b7","role":"authenticated"}', true);
select pg_temp.chk('user_cannot_open_his_own',
  pg_temp.try($q$update public.profiles set voice_enabled = true where id = '00000000-0000-0000-0000-0000000000b7'$q$), '0');

select set_config('request.jwt.claims', json_build_object('sub',(select admin from ids),'role','authenticated')::text, true);
select pg_temp.chk('admin_opens_it',
  pg_temp.try($q$update public.profiles set voice_enabled = true where id = '00000000-0000-0000-0000-0000000000b7'$q$), '1');

select set_config('role','postgres',true);
do $d$ declare r text; begin
  select string_agg(k || ' ' || (case when got = expected then 'ok' else 'FAIL got=' || got || ' expected=' || expected end), E'\n' order by k) into r from res;
  raise exception E'RESULTS\n%', r;
end $d$;

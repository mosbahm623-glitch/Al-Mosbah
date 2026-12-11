-- Test for the app error log (migration 085): any signed-in user can report, only an admin can read, repeats are dropped,
-- and the admin gets one notice. Prints one line per check and ALWAYS rolls back.
begin;
create temp table res (k text, got text, expected text);
grant all on res to authenticated, anon;
create function pg_temp.chk(k text, got anyelement, expected anyelement) returns void language sql as
$f$ insert into res values (k, got::text, expected::text) $f$;
grant execute on function pg_temp.chk(text, anyelement, anyelement) to authenticated, anon;
create temp table ids (admin uuid, other uuid);
grant all on ids to authenticated, anon;
insert into ids select (select id from public.profiles where role = 'admin' and is_active limit 1),
                       (select id from public.profiles where role <> 'admin' and is_active limit 1);

select set_config('role','authenticated',true);
select set_config('request.jwt.claims', json_build_object('sub',(select other from ids),'role','authenticated')::text, true);
select public.log_client_error('boom', 'stack', '#/notifications', 'v1');
select public.log_client_error('boom', 'stack', '#/notifications', 'v1');
select pg_temp.chk('user_cannot_read_errors', (select count(*)::int from public.client_errors), 0);

select set_config('request.jwt.claims', json_build_object('sub',(select admin from ids),'role','authenticated')::text, true);
select pg_temp.chk('admin_reads_one_row_repeat_dropped', (select count(*)::int from public.client_errors where message = 'boom'), 1);
select pg_temp.chk('admin_gets_one_notice', (select count(*)::int from public.notifications where kind = 'app_error'), 1);

select set_config('role','anon',true);
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select pg_temp.chk('anon_cannot_call', (select (not has_function_privilege('anon', 'public.log_client_error(text,text,text,text)', 'execute'))::text), 'true');

select set_config('role','postgres',true);
do $d$ declare r text; begin
  select string_agg(k || ' ' || (case when got = expected then 'ok' else 'FAIL got=' || got || ' expected=' || expected end), E'\n' order by k) into r from res;
  raise exception E'RESULTS\n%', r;
end $d$;

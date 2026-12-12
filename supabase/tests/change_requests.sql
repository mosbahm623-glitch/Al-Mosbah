-- Changes to approved entries and custody returns wait for the admin (migration 086). Always rolls back.
begin;
create temp table res (k text, got text, expected text);
grant all on res to authenticated, anon;
create function pg_temp.chk(k text, got anyelement, expected anyelement) returns void language sql as
$f$ insert into res values (k, got::text, expected::text) $f$;
grant execute on function pg_temp.chk(text, anyelement, anyelement) to authenticated, anon;
create function pg_temp.fails(k text, q text) returns void language plpgsql as
$f$ begin execute q; insert into res values (k, 'ran', 'refused'); exception when others then insert into res values (k, 'refused', 'refused'); end $f$;
grant execute on function pg_temp.fails(text, text) to authenticated;
create function pg_temp.as_user(u uuid) returns void language sql as
$f$ select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); $f$;
grant execute on function pg_temp.as_user(uuid) to authenticated;

insert into private.allowed_emails(email) values ('o@t.local');
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','o@t.local');
update public.profiles set is_active = true, role = 'owner', project_types = array['finishing','furnishing'] where email = 'o@t.local';
insert into public.bank_accounts(name) values ('__CB');
insert into public.user_bank_access(user_id, bank_id) select '00000000-0000-0000-0000-0000000000a1', id from public.bank_accounts where name = '__CB';

create temp table ids (admin uuid, owner uuid, project uuid, bank uuid, entry uuid, adv uuid, ret uuid, req uuid);
grant all on ids to authenticated;
insert into ids (admin, owner, bank) select (select id from public.profiles where role = 'admin' limit 1), '00000000-0000-0000-0000-0000000000a1', id from public.bank_accounts where name = '__CB';
select set_config('role','authenticated',true);
select pg_temp.as_user(admin) from ids;
insert into public.projects(name, type) select '__CP', 'finishing' from ids;
update ids set project = (select id from public.projects where name = '__CP');
insert into public.entries(project_id, kind, category, amount, entry_date, bank_id) select project, 'expense', 'x', 100, current_date, bank from ids;
update ids set entry = (select id from public.entries where project_id = ids.project);
insert into public.advances(holder_name) values ('__CA');
update ids set adv = (select id from public.advances where holder_name = '__CA');

create function pg_temp.row_with(a numeric) returns jsonb language sql as
$f$ select to_jsonb(e) || jsonb_build_object('amount', a) from public.entries e where e.id = (select entry from ids) $f$;
create function pg_temp.amount() returns numeric language sql as $f$ select amount from public.entries where id = (select entry from ids) $f$;
create function pg_temp.rev() returns int language sql as $f$ select rev from public.entries where id = (select entry from ids) $f$;
create function pg_temp.open_req() returns uuid language sql as $f$ select id from public.change_requests where status = 'pending' and created_by = (select owner from ids) limit 1 $f$;
grant execute on function pg_temp.row_with(numeric), pg_temp.amount(), pg_temp.rev(), pg_temp.open_req() to authenticated;

-- owner asks to change an approved entry
select pg_temp.as_user(owner) from ids;
select pg_temp.chk('owner_edit_accepted_as_request', public.edit_entry(entry, pg_temp.rev(), 'fix', pg_temp.row_with(150)), true) from ids;
select pg_temp.chk('old_amount_still_counts', pg_temp.amount(), 100.00::numeric);
select pg_temp.chk('request_is_pending', (select count(*) from public.change_requests where status = 'pending'), 1::bigint);
select pg_temp.fails('one_open_request_only', format('select public.edit_entry(%L, %s, ''again'', pg_temp.row_with(175))', entry, pg_temp.rev())) from ids;
select pg_temp.fails('direct_update_refused', format('update public.entries set amount = 999, edit_reason = ''x'' where id = %L', entry)) from ids;
select pg_temp.fails('owner_cannot_decide', format('select public.decide_change(%L, true)', pg_temp.open_req()));
select pg_temp.fails('owner_cannot_write_requests', 'update public.change_requests set status = ''approved''');

-- admin rejects, then approves a second request
select pg_temp.as_user(admin) from ids;
select pg_temp.fails('reject_needs_reason', format('select public.decide_change(%L, false, '''')', id)) from public.change_requests where status = 'pending';
select public.decide_change(id, false, 'no') from public.change_requests where status = 'pending';
select pg_temp.chk('rejected_changes_nothing', pg_temp.amount(), 100.00::numeric);
select pg_temp.as_user(owner) from ids;
select public.edit_entry(entry, pg_temp.rev(), 'fix', pg_temp.row_with(150)) from ids;
select pg_temp.as_user(admin) from ids;
select pg_temp.chk('approve_edit', public.decide_change(id, true), true) from public.change_requests where status = 'pending';
select pg_temp.chk('approved_amount_applied', pg_temp.amount(), 150.00::numeric);
select pg_temp.chk('entry_still_approved', (select status from public.entries where id = entry), 'approved') from ids;

-- admin edits while a request is open: the request is cancelled
select pg_temp.as_user(owner) from ids;
select public.edit_entry(entry, pg_temp.rev(), 'fix', pg_temp.row_with(160)) from ids;
select pg_temp.as_user(admin) from ids;
select public.edit_entry(entry, pg_temp.rev(), 'mine', pg_temp.row_with(170)) from ids;
select pg_temp.chk('stale_request_cancelled', (select count(*) from public.change_requests where status = 'pending'), 0::bigint);

-- delete request
select pg_temp.as_user(owner) from ids;
select pg_temp.chk('owner_delete_accepted_as_request', public.delete_entry(entry, pg_temp.rev(), 'wrong'), true) from ids;
select pg_temp.chk('not_deleted_yet', (select status from public.entries where id = entry), 'approved') from ids;
select pg_temp.as_user(admin) from ids;
select pg_temp.chk('approve_delete', public.decide_change(id, true), true) from public.change_requests where status = 'pending';
select pg_temp.chk('deleted_after_approval', (select count(*) from public.deleted_entries() d, jsonb_array_elements(d) x where x->>'id' = (select entry::text from ids)), 1::bigint);

-- custody returns
select pg_temp.as_user(owner) from ids;
select pg_temp.fails('owner_direct_return_refused', format('insert into public.advance_returns(advance_id, amount) values (%L, 5)', adv)) from ids;
select public.request_return_change('add', adv, null, 40, current_date, 'n') from ids;
select pg_temp.chk('return_not_recorded_yet', (select count(*) from public.advance_returns where advance_id = adv), 0::bigint) from ids;
select pg_temp.as_user(admin) from ids;
select public.decide_change(id, true) from public.change_requests where status = 'pending';
select pg_temp.chk('return_recorded', (select sum(amount) from public.advance_returns where advance_id = adv), 40.00::numeric) from ids;
update ids set ret = (select id from public.advance_returns where advance_id = ids.adv);
select pg_temp.as_user(owner) from ids;
select public.request_return_change('edit', adv, ret, 30, current_date, null) from ids;
select pg_temp.as_user(admin) from ids;
select public.decide_change(id, true) from public.change_requests where status = 'pending';
select pg_temp.chk('return_edited', (select amount from public.advance_returns where id = ret), 30.00::numeric) from ids;
select pg_temp.as_user(owner) from ids;
select public.request_return_change('delete', adv, ret) from ids;
select pg_temp.chk('return_still_there', (select count(*) from public.advance_returns where id = ret), 1::bigint) from ids;
select pg_temp.as_user(admin) from ids;
select public.decide_change(id, true) from public.change_requests where status = 'pending';
select pg_temp.chk('return_deleted', (select count(*) from public.advance_returns where id = ret), 0::bigint) from ids;

do $$ declare t text; begin
  select string_agg(k || case when got is not distinct from expected then ' ok' else ' FAIL got=' || coalesce(got,'null') end, E'\n') into t from res;
  raise exception E'RESULTS\n%', t;
end $$;
rollback;

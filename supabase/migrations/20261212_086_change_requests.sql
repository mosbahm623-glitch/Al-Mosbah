-- أي تعديل أو مسح من غير الأدمن لقيد معتمد بقى «طلب»: القيد يفضل محسوب بأرقامه القديمة لحد ما الأدمن يوافق.
-- وكمان مرتجع العهدة: المالك يطلب تسجيله أو تعديله أو مسحه، ومايتنفذش إلا بموافقة الأدمن.

create table public.change_requests (
  id uuid primary key default gen_random_uuid(),
  target text not null check (target in ('entry', 'return')),
  action text not null check (action in ('add', 'edit', 'delete')),
  entry_id uuid references public.entries (id) on delete cascade,
  -- مش مربوط بالمرتجع نفسه: الموافقة على المسح بتمسح المرتجع والطلب لازم يفضل
  return_id uuid,
  advance_id uuid references public.advances (id) on delete cascade,
  old_data jsonb,
  new_data jsonb,
  base_rev integer,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  reject_reason text,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz
);
create unique index change_requests_one_entry on public.change_requests (entry_id) where status = 'pending';
create unique index change_requests_one_return on public.change_requests (return_id) where status = 'pending';
create index change_requests_status_idx on public.change_requests (status, created_at);
create index change_requests_created_by_idx on public.change_requests (created_by);
create index change_requests_advance_idx on public.change_requests (advance_id);
create index change_requests_decided_by_idx on public.change_requests (decided_by);

alter table public.change_requests enable row level security;
revoke all on public.change_requests from anon, authenticated;
-- قراءة بس: الكتابة كلها من خلال الدوال اللي تحت
grant select on public.change_requests to authenticated;
create policy change_requests_read on public.change_requests for select to authenticated
  using ((select private.is_admin()) or (created_by = (select auth.uid()) and (select private.is_active_user())));

create function private.notify_change_request(p_title text, p_body text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, title, body, url)
  select p.id, 'pending_entry', p_title, p_body, '#/approvals'
  from public.profiles p where p.role = 'admin' and p.is_active;
$$;
revoke execute on function private.notify_change_request(text, text) from public, anon, authenticated;

-- طلب تعديل أو مسح قيد معتمد. نفس شروط الصلاحيات اللي على الجدول، لأن الدالة بتتخطاها.
create function private.request_entry_change(p_id uuid, p_rev integer, p_action text, p_reason text, p_row jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  e public.entries; n public.entries; uid uuid := (select auth.uid()); who text; proj text; my_role text;
begin
  select * into e from public.entries where id = p_id for update;
  if not found or e.status <> 'approved' or e.rev <> p_rev then return false; end if;
  select role, full_name into my_role, who from public.profiles where id = uid and is_active;
  if my_role is null then raise exception 'not allowed' using errcode = '42501'; end if;
  if not (private.can_see_project(e.project_id) or (e.advance_id is not null and private.can_see_advance(e.advance_id))) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  if p_action = 'delete' then
    if not private.is_staff() then raise exception 'not allowed' using errcode = '42501'; end if;
  else
    if not (private.is_staff() or (e.created_by = uid and private.can_edit_approved_entries() and private.can_edit_own_entries()
        and (private.can_edit('projects') or (e.advance_id is not null and private.can_edit('advances') and private.can_see_advance(e.advance_id))))) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    n := jsonb_populate_record(e, p_row);
    if (n.project_id, n.kind, n.category, n.item, n.contractor_id, n.bank_id, n.amount, n.entry_date, n.notes)
       is not distinct from
       (e.project_id, e.kind, e.category, e.item, e.contractor_id, e.bank_id, e.amount, e.entry_date, e.notes) then
      return true; -- مفيش تغيير
    end if;
    if n.category is null or n.entry_date is null or n.kind not in ('income', 'expense') or n.amount is null
       or n.amount = 0 or (n.kind = 'income' and n.amount < 0) then
      raise exception 'invalid values' using errcode = '22023';
    end if;
    if not private.can_see_project(n.project_id) then raise exception 'not allowed' using errcode = '42501'; end if;
    if n.project_id is distinct from e.project_id and my_role = 'user'
       and exists (select 1 from public.user_project_access a where a.user_id = uid)
       and not exists (select 1 from public.user_project_access a where a.user_id = uid and a.project_id = n.project_id) then
      raise exception 'project not allowed' using errcode = 'P0001';
    end if;
    if n.bank_id is null and n.advance_id is null and e.bank_id is not null then
      raise exception 'bank required' using errcode = 'P0001';
    end if;
    if my_role = 'owner' and n.bank_id is not null and n.bank_id is distinct from e.bank_id
       and not exists (select 1 from public.user_bank_access b where b.user_id = uid and b.bank_id = n.bank_id) then
      raise exception 'bank not allowed' using errcode = 'P0001';
    end if;
  end if;

  if exists (select 1 from public.change_requests r where r.entry_id = p_id and r.status = 'pending') then
    raise exception 'change already pending' using errcode = 'P0001';
  end if;

  select name into proj from public.projects where id = e.project_id;
  insert into public.change_requests (target, action, entry_id, advance_id, old_data, new_data, base_rev, reason, created_by)
  values (
    'entry', p_action, p_id, e.advance_id,
    jsonb_build_object('seq', e.seq, 'project_id', e.project_id, 'kind', e.kind, 'category', e.category, 'item', e.item,
      'contractor_id', e.contractor_id, 'bank_id', e.bank_id, 'amount', e.amount, 'entry_date', e.entry_date, 'notes', e.notes),
    case when p_action = 'edit' then jsonb_build_object('project_id', n.project_id, 'kind', n.kind, 'category', n.category,
      'item', n.item, 'contractor_id', n.contractor_id, 'bank_id', n.bank_id, 'amount', n.amount, 'entry_date', n.entry_date,
      'notes', n.notes) end,
    e.rev, p_reason, uid);
  perform private.notify_change_request(
    case when p_action = 'delete' then 'طلب مسح قيد' else 'طلب تعديل قيد' end || coalesce(' من ' || who, ''),
    'قيد #' || e.seq || ' · ' || coalesce(proj, '') || ' · ' || e.amount::text || ' ج.م · السبب: ' || p_reason);
  update public.data_pings set at = now() where id = 1;
  return true;
end;
$$;
revoke execute on function private.request_entry_change(uuid, integer, text, text, jsonb) from public, anon;
grant execute on function private.request_entry_change(uuid, integer, text, text, jsonb) to authenticated;

create or replace function public.edit_entry(p_id uuid, p_rev integer, p_reason text, p_row jsonb)
returns boolean language plpgsql set search_path = '' as $function$
declare r text := btrim(coalesce(p_reason, '')); n integer;
begin
  if char_length(r) < 2 then raise exception 'reason required' using errcode = '22023'; end if;
  if not private.is_admin() and exists (select 1 from public.entries where id = p_id and status = 'approved') then
    return private.request_entry_change(p_id, p_rev, 'edit', r, p_row);
  end if;
  perform set_config('app.edit_reason', r, true);
  update public.entries set
    project_id = (p_row->>'project_id')::uuid,
    kind = p_row->>'kind',
    category = p_row->>'category',
    item = p_row->>'item',
    contractor_id = (p_row->>'contractor_id')::uuid,
    bank_id = (p_row->>'bank_id')::uuid,
    amount = (p_row->>'amount')::numeric,
    entry_date = (p_row->>'entry_date')::date,
    notes = p_row->>'notes'
  where id = p_id and rev = p_rev;
  get diagnostics n = row_count;
  perform set_config('app.edit_reason', '', true);
  return n > 0;
end;
$function$;

create or replace function public.delete_entry(p_id uuid, p_rev integer, p_reason text)
returns boolean language plpgsql security definer set search_path = '' as $function$
declare e public.entries; uid uuid := (select auth.uid()); r text := btrim(coalesce(p_reason, ''));
begin
  if char_length(r) < 2 then raise exception 'reason required' using errcode = '22023'; end if;
  select * into e from public.entries where id = p_id for update;
  if not found or e.status = 'deleted' or e.rev <> p_rev then return false; end if;
  if e.status = 'approved' and not private.is_admin() then
    return private.request_entry_change(p_id, p_rev, 'delete', r, null);
  end if;
  if not (private.is_staff() or (e.created_by = uid and e.status <> 'approved'
      and private.can_delete_own_entries()
      and (private.can_edit('projects') or (e.advance_id is not null and private.can_edit('advances') and private.can_see_advance(e.advance_id))))) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform set_config('app.entry_action', 'delete', true);
  update public.entries set status = 'deleted', status_before_delete = e.status, deleted_at = now(), deleted_by = uid, delete_reason = r where id = p_id;
  perform set_config('app.entry_action', '', true);
  update public.data_pings set at = now() where id = 1;
  return true;
end;
$function$;

-- سد الطريق المباشر: التعديل على الجدول نفسه لقيد معتمد من غير الأدمن مرفوض.
-- الاسم بيبدأ بـ aa عشان يشتغل قبل باقي المحفزات.
create function private.guard_approved_entry()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'approved' and (select auth.uid()) is not null and not (select private.is_admin())
     and coalesce(current_setting('app.entry_action', true), '') = ''
     and (new.project_id, new.kind, new.category, new.item, new.contractor_id, new.bank_id, new.amount, new.entry_date, new.notes, new.advance_id)
         is distinct from
         (old.project_id, old.kind, old.category, old.item, old.contractor_id, old.bank_id, old.amount, old.entry_date, old.notes, old.advance_id) then
    raise exception 'approval required' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function private.guard_approved_entry() from public, anon, authenticated;
create trigger aa_guard_approved_entry before update on public.entries
  for each row execute function private.guard_approved_entry();

-- لو القيد اتغيّر أو اتمسح وعليه طلب مفتوح (بإيد الأدمن)، الطلب القديم يتلغى
create function private.cancel_stale_requests()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.change_requests set status = 'cancelled', decided_at = now(), decided_by = (select auth.uid())
  where entry_id = new.id and status = 'pending';
  return null;
end;
$$;
revoke execute on function private.cancel_stale_requests() from public, anon, authenticated;
create trigger cancel_stale_requests after update on public.entries
  for each row execute function private.cancel_stale_requests();

-- ===== مرتجع العهدة: الأدمن بس يكتب مباشرة، والمالك يطلب =====
drop policy advance_returns_insert on public.advance_returns;
drop policy advance_returns_update on public.advance_returns;
drop policy advance_returns_delete on public.advance_returns;
create policy advance_returns_insert on public.advance_returns for insert to authenticated
  with check ((select private.is_admin()));
create policy advance_returns_update on public.advance_returns for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy advance_returns_delete on public.advance_returns for delete to authenticated
  using ((select private.is_admin()));

create function public.request_return_change(
  p_action text, p_advance uuid, p_return uuid default null,
  p_amount numeric default null, p_date date default null, p_notes text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare x public.advance_returns; uid uuid := (select auth.uid()); who text; holder text; rid uuid := p_return; adv uuid := p_advance;
begin
  if not private.is_staff() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_action not in ('add', 'edit', 'delete') or p_action is null then raise exception 'invalid action' using errcode = '22023'; end if;
  if p_action <> 'delete' and (p_amount is null or p_amount <= 0 or p_date is null) then
    raise exception 'invalid values' using errcode = '22023';
  end if;
  if p_action = 'add' then
    rid := null;
  else
    select * into x from public.advance_returns where id = p_return for update;
    if not found then return false; end if;
    if x.transfer_id is not null then raise exception 'not allowed' using errcode = '42501'; end if;
    adv := x.advance_id;
    if exists (select 1 from public.change_requests r where r.return_id = p_return and r.status = 'pending') then
      raise exception 'change already pending' using errcode = 'P0001';
    end if;
  end if;
  select holder_name into holder from public.advances where id = adv;
  if holder is null then raise exception 'custody not found' using errcode = '22023'; end if;
  select full_name into who from public.profiles where id = uid;
  insert into public.change_requests (target, action, return_id, advance_id, old_data, new_data, created_by)
  values (
    'return', p_action, rid, adv,
    case when rid is not null then jsonb_build_object('amount', x.amount, 'returned_on', x.returned_on, 'notes', x.notes) end,
    case when p_action <> 'delete' then jsonb_build_object('amount', p_amount, 'returned_on', p_date, 'notes', nullif(btrim(coalesce(p_notes, '')), '')) end,
    uid);
  perform private.notify_change_request(
    case p_action when 'add' then 'طلب تسجيل مرتجع عهدة' when 'edit' then 'طلب تعديل مرتجع عهدة' else 'طلب مسح مرتجع عهدة' end
      || coalesce(' من ' || who, ''),
    holder || ' · ' || coalesce(p_amount, x.amount)::text || ' ج.م');
  update public.data_pings set at = now() where id = 1;
  return true;
end;
$$;
revoke execute on function public.request_return_change(text, uuid, uuid, numeric, date, text) from public, anon;
grant execute on function public.request_return_change(text, uuid, uuid, numeric, date, text) to authenticated;

-- قرار الأدمن: موافقة (ينفّذ) أو رفض بسبب
create function public.decide_change(p_id uuid, p_approve boolean, p_reason text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare q public.change_requests; uid uuid := (select auth.uid()); why text := btrim(coalesce(p_reason, '')); n integer := 1;
begin
  if not private.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select * into q from public.change_requests where id = p_id for update;
  if not found or q.status <> 'pending' or p_approve is null then return false; end if;

  if not p_approve then
    if char_length(why) < 2 then raise exception 'reason required' using errcode = '22023'; end if;
    update public.change_requests set status = 'rejected', reject_reason = why, decided_by = uid, decided_at = now() where id = p_id;
    insert into public.notifications (user_id, kind, title, body, url)
    values (q.created_by, 'rejected', 'اترفض طلبك',
      case when q.target = 'entry' then 'قيد #' || (q.old_data->>'seq') else 'مرتجع عهدة' end || ' · السبب: ' || why, '#/');
    update public.data_pings set at = now() where id = 1;
    return true;
  end if;

  -- القرار يتسجّل الأول، عشان محفز إلغاء الطلبات القديمة ما يلغيش الطلب ده نفسه
  update public.change_requests set status = 'approved', decided_by = uid, decided_at = now() where id = p_id;

  if q.target = 'entry' then
    if not exists (select 1 from public.entries where id = q.entry_id and rev = q.base_rev and status = 'approved') then
      n := 0;
    elsif q.action = 'delete' then
      perform set_config('app.entry_action', 'delete', true);
      update public.entries set status = 'deleted', status_before_delete = 'approved', deleted_at = now(),
        deleted_by = q.created_by, delete_reason = q.reason where id = q.entry_id;
      perform set_config('app.entry_action', '', true);
    else
      n := case when public.edit_entry(q.entry_id, q.base_rev, q.reason, q.new_data) then 1 else 0 end;
    end if;
  elsif q.action = 'add' then
    insert into public.advance_returns (advance_id, amount, returned_on, notes)
    values (q.advance_id, (q.new_data->>'amount')::numeric, (q.new_data->>'returned_on')::date, q.new_data->>'notes');
  else
    -- لو المرتجع اتغيّر بعد الطلب، مايتنفذش على بيانات ماشافهاش الأدمن
    if not exists (select 1 from public.advance_returns a where a.id = q.return_id and a.transfer_id is null
        and a.amount = (q.old_data->>'amount')::numeric and a.returned_on = (q.old_data->>'returned_on')::date) then
      n := 0;
    elsif q.action = 'delete' then
      delete from public.advance_returns where id = q.return_id;
    else
      update public.advance_returns set amount = (q.new_data->>'amount')::numeric,
        returned_on = (q.new_data->>'returned_on')::date, notes = q.new_data->>'notes' where id = q.return_id;
    end if;
  end if;

  if n = 0 then
    update public.change_requests set status = 'cancelled' where id = p_id;
  end if;
  update public.data_pings set at = now() where id = 1;
  return n > 0;
end;
$$;
revoke execute on function public.decide_change(uuid, boolean, text) from public, anon;
grant execute on function public.decide_change(uuid, boolean, text) to authenticated;

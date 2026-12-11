-- إلغاء ميزة ملخص الأسبوع (الصفحة وتذكير الخميس) بطلب المالك. مفيش بيانات حسابات بتتأثر.
drop function if exists private.send_weekly_summary_reminder();
drop function if exists public.weekly_summary_settings();
drop function if exists public.save_weekly_summary_settings(boolean, boolean, boolean);
drop function if exists public.weekly_low_advances();
drop table if exists private.weekly_summary_settings;

delete from public.notifications where kind = 'weekly_summary';
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check
  check (kind in ('low_balance', 'test', 'pending_entry', 'advance_low', 'rejected'));

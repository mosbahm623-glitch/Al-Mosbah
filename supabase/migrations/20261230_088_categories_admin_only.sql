-- بند جديد (أو تغيير اسم بند): الأدمن بس. المالك والمستخدم بيختاروا من البنود الموجودة.
-- أسماء البيان (expense_items) زي ما هي: أي حد بيسجّل قيد بيضيف منها.
alter policy expense_categories_insert on public.expense_categories
  with check ((select private.is_admin()));
alter policy expense_categories_update on public.expense_categories
  using ((select private.is_admin())) with check ((select private.is_admin()));

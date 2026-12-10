-- رقم واتساب مستلم العهدة (المهندس): بيتبعتله إشعار تلقائي لما تتسجل له دفعة.
-- اختياري، ولو اتكتب لازم يكون موبايل مصري 11 رقم (01xxxxxxxxx).
alter table public.advances
  add column if not exists holder_phone text
  check (holder_phone is null or holder_phone ~ '^01[0125][0-9]{8}$');

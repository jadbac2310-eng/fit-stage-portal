-- トレーナー・スタッフの振込先の口座（2026-12-20 尚樹「口座も入れられるようにして」）。
-- 住所・電話番号と同じ表 member_private に置く（RLS 有効・ポリシー無し＝サーバーの管理者用のつながりだけが読める）。
alter table public.member_private
  add column if not exists bank_name text,
  add column if not exists bank_branch text,
  add column if not exists bank_account_type text,
  add column if not exists bank_account_number text,
  add column if not exists bank_account_holder text;

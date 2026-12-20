-- トレーナー・スタッフの個人の連絡先（2026-12-20 尚樹「トレーナーのインボイスや住所、個人情報をポータルで管理したい。住所・電話番号・メールアドレスとか」）。
-- members とは別の表にする：members は担当者の一覧として、ほかの画面（スケジュールなど）にも
-- スタッフ全員の分が送られるため。ここは管理者と本人だけが、担当者マスタの編集画面で見る。
-- 読み書きはサーバーの管理者用のつながり（service role）だけ。RLS を有効にして、ポリシーは作らない
-- （ブラウザから直接は読めない）。
create table if not exists public.member_private (
  member_id   uuid primary key references public.members(id) on delete cascade,
  postal_code text,
  address     text,
  phone       text,
  updated_at  timestamptz not null default now()
);
alter table public.member_private enable row level security;

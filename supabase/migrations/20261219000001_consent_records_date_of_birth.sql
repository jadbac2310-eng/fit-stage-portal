-- 確認事項の同意ボタンで、レッスンを受ける方の生年月日も聞く（2026-12-19 尚樹「生年月日も入れといて」）。
-- 前に届いた記録は空のまま。「体験レッスンを登録」で顧客の生年月日（customers.date_of_birth）になる。
alter table public.consent_records add column if not exists date_of_birth date;

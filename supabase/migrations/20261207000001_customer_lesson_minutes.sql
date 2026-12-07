-- レッスンの基本の長さ（分）を顧客ごとに持つ（2026-12-07 尚樹「大阪西電設は基本90分」）
-- 空なら60分。レッスン登録の終了時刻の初期値に使う。何回流しても安全。

alter table public.customers add column if not exists lesson_minutes integer;

-- 大阪西電設を90分に（まだ入っていないときだけ）
update public.customers
   set lesson_minutes = 90
 where full_name like '%大阪西電設%'
   and lesson_minutes is null;

-- 確認：90分になったお客様（大阪西電設が出ればOK）
select full_name, lesson_minutes
  from public.customers
 where lesson_minutes is not null
 order by full_name;

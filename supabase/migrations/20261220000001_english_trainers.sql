-- 2026-12-20 尚樹「入れて。全員追加して」
-- 英語対応トレーナー：話せる言語・生年月日を入れ、カラム・藤島さんを担当者に足す（グローバルチーム）。
-- ログイン（パスワード）はここでは作らない。担当者マスタの「編集」で作る。
-- 何回流しても同じ結果になる。

-- 話せる言語・生年月日（空のところだけ入れる）
update public.members set languages = '日本語・English・イタリア語'
 where name = 'Ancora Samuel' and (languages is null or languages = '');
update public.members set languages = '日本語・English'
 where name = 'クーパー　流久' and (languages is null or languages = '');
update public.members set languages = 'English', birth_date = coalesce(birth_date, date '2004-07-06')
 where name = 'Carl Pontin' and (languages is null or languages = '' or birth_date is null);

-- カラム（名前に「Karam」を入れる＝HPの体験予約の指名が自動で入る）
insert into public.members (name, role, languages, birth_date, team)
select 'Karam Alomari', 'トレーナー', 'English・アラビア語', date '2001-06-27', 'english'
 where not exists (select 1 from public.members where name ilike '%karam%');

-- 藤島さん（名前の字は「秀伍」。はじめ「秀悟」で入れていたのを 2026-12-28 に直した）
insert into public.members (name, email, role, languages, birth_date, team)
select '藤島 秀伍', 'syugo200357@gmail.com', 'トレーナー', '日本語・English', date '2003-05-07', 'english'
 where not exists (select 1 from public.members where name like '藤島%' or lower(email) = 'syugo200357@gmail.com');

-- 確認
select name, role, team, languages, birth_date::text as birth, (email is not null) as has_email, (auth_user_id is not null) as has_login
  from public.members
 where team = 'english'
 order by created_at;

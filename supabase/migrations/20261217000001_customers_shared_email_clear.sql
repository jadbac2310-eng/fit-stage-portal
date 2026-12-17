-- 2026-12-17 尚樹「19人のメールは空にしといて」
-- メールの無いお客様に、代わりに同じ1つのアドレスを入れていた（在籍中の19人）。
-- そのアドレスで入会フォームが届くと、別の人と取り違える（lib/join-match.ts は 12/17 に直した）ので、空にする。
-- アドレスそのものはここに書かない（個人のアドレスのため）。「在籍中などで、同じメールの顧客が10人以上いる」アドレスだけを対象にする。
-- 家族で同じアドレスを使っている2人（Dakin Ferris・Mai&Kai）は対象外（2人だけなので）。
-- 何回流しても安全（2回目は対象が0人）。

with shared as (
  select lower(email) as e
    from public.customers
   where coalesce(email, '') <> '' and status <> 'inactive'
   group by 1
  having count(*) >= 10
), cleared as (
  update public.customers c
     set email = null, updated_at = now()
    from shared s
   where lower(c.email) = s.e
  returning c.full_name
)
select count(*) as "メールを空にした人数" from cleared;

-- 確認：同じメールが10人以上の顧客に入っているアドレスの数（0 なら済み）
select count(*) as "残っている共有アドレス"
  from (select lower(email) from public.customers where coalesce(email, '') <> '' group by 1 having count(*) >= 10) x;

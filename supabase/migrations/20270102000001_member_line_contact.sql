-- 2027-01-02 野口さん「組織図をタッチして、連絡先とか LINE が分かるように」（尚樹の依頼）
-- トレーナー本人の LINE（ID か、友だち追加のリンク）。電話は member_private.phone、メールは members.email をそのまま使う。
-- members.line_user_id（ポータルの通知用の番号）とは別のもの。何回流しても安全。
alter table public.member_work_info add column if not exists line_contact text;

-- 確認の表
select count(*) filter (where line_contact is not null) as "LINE が入っている人",
       (select relrowsecurity from pg_class where oid = 'public.member_work_info'::regclass) as "RLS"
  from public.member_work_info;

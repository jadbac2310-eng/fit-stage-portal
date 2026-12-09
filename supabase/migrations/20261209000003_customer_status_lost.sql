-- 顧客の状況に「体験のみ（入会せず）」= 'lost' を足す（2026-12-09 尚樹「体験不成約のときのために」）。
-- これからは、体験の契約結果を「不成立」にすると自動でこれになる（ポータル側）。
-- 何回流しても大丈夫。

-- 1) 状況の決まりに lost を足す
alter table public.customers drop constraint if exists customers_status_check;
alter table public.customers add constraint customers_status_check
  check (status in ('active', 'inactive', 'pending', 'trial', 'lost'));

-- 2) 今までの「体験だけで入会しなかった人」を「体験のみ」に
--    どちらも：成約した体験が無い・通常レッスン（キャンセル以外）が無い・回数券が無い
--    ・退会にしてある人 … 体験を受けている（キャンセル以外）
--    ・体験申し込み・審査中のままの人 … 体験の契約結果が「不成立」
with changed as (
  update public.customers c
     set status = 'lost', updated_at = now()
   where (
           (c.status = 'inactive' and exists (
              select 1 from public.trial_lessons t
               where (t.customer_id = c.id or t.pair_customer_id = c.id)
                 and t.status not in ('cancelled', 'cancelled_same_day')))
        or (c.status in ('trial', 'pending') and exists (
              select 1 from public.trial_lessons t
               where (t.customer_id = c.id or t.pair_customer_id = c.id)
                 and t.contracted = false))
         )
     and not exists (select 1 from public.trial_lessons t
                      where (t.customer_id = c.id or t.pair_customer_id = c.id) and t.contracted = true)
     and not exists (select 1 from public.lessons l
                      where l.customer_id = c.id and l.status <> 'cancelled')
     and not exists (select 1 from public.session_passes p where p.customer_id = c.id)
  returning c.full_name, c.created_at
)
select full_name as "体験のみにした人", to_char(created_at at time zone 'Asia/Tokyo', 'YYYY/MM/DD') as "登録"
  from changed
union all
select '（合計）体験のみ ' || ((select count(*) from public.customers where status = 'lost') + (select count(*) from changed)) || '名', null
order by 2 nulls last, 1;

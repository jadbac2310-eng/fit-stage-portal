-- 新しい条件の歩合（2026-12-17 尚樹「研修は3000円から、オンラインは70%、出張は45%から」「これから入る人だけ」）
-- 担当者ごとの「対面の歩合率（％）」。入っている人は 対面＝この率・オンライン＝70%。空の人は今までどおり 50%・80%。
-- commission_rate とは別の列にする（commission_rate には計算に使われていない古い値が残っているため）。
alter table public.members add column if not exists new_terms_rate numeric;

-- 確認：新しい列が空の人の数（全員のはず）
select count(*) filter (where new_terms_rate is null) as empty, count(*) as total from public.members;

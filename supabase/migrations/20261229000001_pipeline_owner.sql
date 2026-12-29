-- 応募者・新規のお客さまの「担当」（2026-12-29 尚樹「問い合わせのやつ、担当誰とかってパッと見れるように。LINE とかメールを読み取って見抜いてほしい」）
-- owner_member_id … 担当（members.id）。空＝まだ分からない（画面では、受付の担当を「見込み」として出す）
-- owner_manual    … 手で決めた（自動で変えない）
-- 何回流しても安全。
alter table public.pipeline_entries add column if not exists owner_member_id uuid;
alter table public.pipeline_entries add column if not exists owner_manual boolean not null default false;

select count(*) as "全部の行", count(owner_member_id) as "担当が入っている行",
       (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'pipeline_entries' and column_name in ('owner_member_id', 'owner_manual')) as "足した列"
  from public.pipeline_entries;

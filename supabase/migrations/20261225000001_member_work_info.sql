-- 2026-12-25 尚樹「エリアとか行ける時間帯とか、トレーナー一覧を見たときにパッと分かるように。サムと俺とあいみは見られるように」
-- トレーナーごとの 対応エリア・行ける時間帯・メモ。members（全員の画面に送られる）とは別の表に置く。
-- 見られるのは 管理者・受付の担当（サム・野口）と本人。何回流しても安全。
create table if not exists public.member_work_info (
  member_id  uuid primary key references public.members(id) on delete cascade,
  areas      text,
  hours      text,
  note       text,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.member_work_info enable row level security;

-- 確認の表
select count(*) as "件数",
       (select relrowsecurity from pg_class where oid = 'public.member_work_info'::regclass) as "RLS"
  from public.member_work_info;

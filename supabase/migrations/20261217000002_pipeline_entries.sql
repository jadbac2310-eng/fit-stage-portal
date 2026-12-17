-- 応募者・新規のお客さま（/pipeline。2026-12-17 尚樹「トレーナー応募は全部ポータルにリストアップ。連絡がついているか、
-- 日程が決まっているかを全部確認できるように。LINE と Gmail でやり取りしている新規のお客さんもリストアップ。全部随時更新で」）
--
-- 1行＝1人。kind で2つに分ける：
--   applicant … トレーナーの応募者（HP の応募フォーム・info@ への直接のメール・Instagram など）
--   lead      … 新規のお客さま（公式LINE・メール・HP のお問い合わせで話している、まだ顧客でない人）
-- ポータルが画面を開いたとき・「更新」・毎日の cron で、Gmail・公式LINE の受信・お問い合わせから足していく（lib/pipeline.ts）。
-- 手で直した所（*_manual・memo・hidden）は、自動の取り込みで上書きしない。
--
-- 何回流しても安全（create table if not exists・add column if not exists）。
create table if not exists public.pipeline_entries (
  id                uuid primary key default gen_random_uuid(),
  kind              text not null check (kind in ('applicant', 'lead')),
  -- 経路。applicant: hp_form / email / line / instagram / manual
  --       lead:      line_store / line_onsite / email / contact_form
  source            text not null default 'manual',
  -- 同じ人を二重にしない鍵（kind の中で1つ）。
  --   applicant: 'email:<小文字のメール>' または 'manual:<何か>'
  --   lead:      'line:<store|onsite>:<LINE userId>' または 'email:<小文字のメール>'
  dedupe_key        text not null,
  name              text,
  email             text,
  phone             text,
  area              text,                         -- 地域・希望エリア（在留資格などの短いメモも）
  detail            text,                         -- 最初の連絡の1行
  first_at          timestamptz,                  -- 届いた日（最初の連絡）
  last_in_at        timestamptz,                  -- 相手から最後に届いた時刻
  last_out_at       timestamptz,                  -- こちらから最後に送った時刻（Gmail で分かるものだけ）
  contacted         boolean not null default false, -- 応募者＝連絡済み／お客さま＝返信済み
  contacted_manual  boolean,                      -- 手で決めた値（null＝自動）
  interview_at      timestamptz,                  -- 面談の日時（応募者だけ）
  interview_manual  boolean not null default false, -- 面談の日時を手で入れた（自動で上書きしない）
  status            text not null default 'new',
  -- applicant: new / contacted / scheduled / interviewed / hired / declined
  -- lead:      new / talking / trial / joined / declined
  status_manual     boolean not null default false, -- 状況を手で決めた（自動で進めない）
  memo              text,
  hidden            boolean not null default false, -- 一覧から外した（「お客さまではない」など。取り込み直しても外したまま）
  gmail_thread_ids  text[] not null default '{}',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create unique index if not exists pipeline_entries_kind_key_idx on public.pipeline_entries (kind, dedupe_key);
create index if not exists pipeline_entries_kind_first_idx on public.pipeline_entries (kind, first_at desc);

-- ポータルは service role で読むので、ポリシーは作らない（公開キーからは読めない）
alter table public.pipeline_entries enable row level security;

-- 確認：表ができていれば、件数（はじめは 0）が出る
select count(*) as "件数" from public.pipeline_entries;

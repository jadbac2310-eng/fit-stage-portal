-- お客さまアンケート（2026-12-18 尚樹「体験後と月に一回送るアンケート、システム化したい」）
--
-- 1行＝お客様に送るアンケート1回分。
--   kind = 'trial'   … 体験のあと（体験の当日の夜に作る。trial_lesson_id で体験1回につき1つ）
--   kind = 'monthly' … 月1回（毎月1日に、前の月にレッスンを受けた個人のお客様へ。period = 'YYYY-MM'）
-- token はお客様に送るリンクの合言葉（/survey?t=...）。ログインなしで、その1回分だけ答えられる。
-- メールがあるお客様には自動で送り（sent_via = 'email'）、無いお客様はポータルの「お客さまの声」に
-- 「LINE で送る」リストとして出る（スタッフが送って「送った」を押すと sent_via = 'line'）。
--
-- 何回流しても安全（if not exists）。
create table if not exists public.customer_surveys (
  id                 uuid primary key default gen_random_uuid(),
  kind               text not null check (kind in ('trial', 'monthly')),
  customer_id        uuid not null references public.customers(id) on delete cascade,
  trial_lesson_id    uuid references public.trial_lessons(id) on delete set null,
  period             text,                       -- 月1回の対象の月 'YYYY-MM'
  trainer_member_id  uuid,                       -- 体験の担当／その月にいちばん多く担当したトレーナー
  store_key          text,                       -- 口コミのリンクに使う店舗（esaka / shonai / sone-shiroyama。出張・オンラインは空＝江坂店の口コミ）
  lang               text not null default 'ja' check (lang in ('ja', 'en')),
  token              text not null,
  created_at         timestamptz not null default now(),
  sent_at            timestamptz,
  sent_via           text check (sent_via in ('email', 'line')),
  answered_at        timestamptz,
  answers            jsonb,
  satisfaction       int,                        -- 満足度（1〜5）。集計しやすいように別の列にも持つ
  nps                int,                        -- すすめたい度（0〜10。月1回だけ）
  trainer_score      int                         -- 担当の説明や対応（1〜5。月1回だけ）
);

create unique index if not exists customer_surveys_token_idx on public.customer_surveys (token);
create unique index if not exists customer_surveys_trial_idx on public.customer_surveys (trial_lesson_id) where kind = 'trial' and trial_lesson_id is not null;
create unique index if not exists customer_surveys_monthly_idx on public.customer_surveys (customer_id, period) where kind = 'monthly';
create index if not exists customer_surveys_created_idx on public.customer_surveys (created_at desc);

-- このお客様にはアンケートを送らない（お客様がリンクから止めた／スタッフが止めた）
alter table public.customers add column if not exists survey_opt_out boolean not null default false;

-- ポータルは service role で読むので、ポリシーは作らない（公開キーからは読めない）
alter table public.customer_surveys enable row level security;

select count(*) as "件数" from public.customer_surveys;

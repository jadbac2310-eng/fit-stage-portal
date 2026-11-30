-- 確認事項への同意の記録（2026-11-30 尚樹「同意の記録をポータルに一覧で持つ」）
--
-- HPのフォーム（体験予約・英語の初回フォーム・入会フォーム4枚）で、お客様が
-- 「健康状態・ケガ・個人情報の取り扱いに関する確認事項」（HPの /consent/・/en/consent/）に
-- 同意して送ったときに、1件ずつここに残す。
-- 体験の備考や顧客の情報はあとから書きかえられるので、「いつ・どの版に同意したか」を
-- 別に持っておく（入会申込書を原本として残しているのと同じ考え方）。
--
-- 何回流しても安全（create table if not exists）。
create table if not exists public.consent_records (
  id              uuid primary key default gen_random_uuid(),
  agreed_at       timestamptz not null default now(),   -- 同意した日時（フォームが届いた時刻）
  customer_id     uuid references public.customers(id) on delete set null,
  full_name       text not null,                        -- 送ったときのお名前（顧客を消しても残る）
  email           text,
  phone_number    text,
  form            text not null,                        -- どのフォームか（体験予約／英語の初回フォーム／入会（店舗）など）
  language        text,                                 -- 'ja'／'en'
  consent_version text,                                 -- 確認事項の版（制定日・改定日。例 '2026-12-01'）
  health_answer   text,                                 -- 持病・ケガなどの申告（あり／なし。聞いていないフォームは空）
  health_detail   text,                                 -- 申告の中身（書いてもらった文、または「持病・通院: ある」など）
  application_id  uuid references public.membership_applications(id) on delete set null,
  created_at      timestamptz not null default now()
);

create index if not exists consent_records_agreed_at_idx on public.consent_records (agreed_at desc);
create index if not exists consent_records_customer_idx on public.consent_records (customer_id);

alter table public.consent_records enable row level security;

-- 確認：表ができていれば、件数（はじめは 0）が出る
select count(*) as "件数" from public.consent_records;

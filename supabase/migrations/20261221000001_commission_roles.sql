-- 2027年1月からの報酬の計算（獲得者・調整担当・場所代の差し引き）に要る欄と表（2026-12-21 尚樹「進めて」）。
-- Supabase の SQL Editor に貼って流す（npx supabase db push は使わない）。何度流しても同じ結果になる。
-- 12月までの報酬は変わらない（表と欄を足すだけ）。

-- 1. 獲得者（お客様ごとに1人。空欄可。代表だけが決める）
alter table public.customers
  add column if not exists acquirer_member_id uuid references public.members(id) on delete set null;

-- 2. 調整担当の履歴（この月から この人。member_id が空なら、その月から調整担当なし）
create table if not exists public.customer_coordinators (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  member_id   uuid references public.members(id) on delete set null,
  start_month date not null check (extract(day from start_month) = 1),
  created_at  timestamptz not null default now(),
  created_by  uuid references public.members(id) on delete set null,
  unique (customer_id, start_month)
);
alter table public.customer_coordinators enable row level security;

-- 3. 調整担当の報酬を払う条件（本人が担当したレッスンが月◯回以上。空なら条件なし）
alter table public.members
  add column if not exists coordinator_min_own_lessons integer
    check (coordinator_min_own_lessons is null or coordinator_min_own_lessons >= 0);
update public.members set coordinator_min_own_lessons = 4
  where name = 'Ancora Samuel' and coordinator_min_own_lessons is null;

-- 4. 割合などの数字（6か月ごとに見直す）
create table if not exists public.commission_settings (
  key        text primary key,
  value      numeric not null,
  note       text,
  updated_at timestamptz not null default now()
);
alter table public.commission_settings enable row level security;
insert into public.commission_settings (key, value, note) values
  ('trainer_rate',            45,   '担当トレーナー（%）'),
  ('acquirer_onsite_rate',    10,   '獲得者・出張（%）'),
  ('acquirer_store_rate',      5,   '獲得者・店舗（%）'),
  ('coord_rate',               5,   '調整担当・通常（%）'),
  ('coord_boost_onsite_rate', 10,   '調整担当・達成後・出張（%）'),
  ('coord_boost_store_rate',   8,   '調整担当・達成後・店舗（%）'),
  ('online_trainer_rate',     70,   'オンライン・担当トレーナー（%）'),
  ('venue_threshold_60',    2000,   '場所代の基準（円）'),
  ('venue_threshold_90',    3000,   '90分レッスンの場所代の基準（円）'),
  ('boost_count',             40,   '達成の本数（月）'),
  ('boost_months',             3,   '達成・戻りの連続月数'),
  ('acquirer_lapse_months',    3,   'レッスンが無い月が何か月続いたら獲得者を外すか')
on conflict (key) do nothing;

-- 契約管理（トレーナーごとの業務委託契約の情報）。2026-12-21 尚樹「進めて」。
-- Supabase の SQL Editor に貼って流す（npx supabase db push は使わない）。何度流しても同じ結果になる。
-- members・member_private は変えない（住所・電話・口座は member_private のまま。研修・インボイスは members の欄を見せる）。
-- RLS は有効・ポリシー無し（ブラウザから直接は読めない。サーバーの管理者用のつながりだけ）＝ member_private と同じ守り方。
create table if not exists public.member_contracts (
  member_id                 uuid primary key references public.members(id) on delete cascade,
  appendix_type             text check (appendix_type in ('ja_trainer','en_trainer','sam','noguchi')),
  status                    text not null default 'preparing' check (status in ('preparing','waiting_info','sent','signed')),
  missing_info              text,
  special_terms             text,
  nationality               text check (nationality in ('japanese','foreign')),
  residence_status          text,
  residence_expiry          date,
  work_restriction          text check (work_restriction in ('none','status_only','designated_only','not_allowed')),
  outside_permission        boolean,
  outside_permission_expiry date,
  card_checked_on           date,
  gmo_sent_on               date,
  signed_on                 date,
  memo                      text,
  updated_at                timestamptz not null default now(),
  updated_by                uuid references public.members(id) on delete set null
);
alter table public.member_contracts enable row level security;

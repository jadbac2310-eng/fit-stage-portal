-- 契約書の PDF をポータルに保存する（2026-12-26 尚樹「契約書もさ、ポータルに保存できない？」）。
-- Supabase の SQL Editor に貼って流す（npx supabase db push は使わない）。何度流しても同じ結果になる。
-- 保管場所（storage の bucket）は公開しない。ブラウザから直接は読めず、サーバーが1分だけ開ける URL を作って渡す。
-- 表は RLS 有効・ポリシー無し（member_contracts と同じ守り方。サーバーの管理者用のつながりだけが読み書きする）。
-- 見られるのは代表（全員分）と、「本人にも見せる」にした PDF の本人だけ（はじめは全部「代表だけ」）。

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('member-contracts', 'member-contracts', false, 20971520, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 20971520, allowed_mime_types = array['application/pdf'];

create table if not exists public.member_contract_files (
  id                  uuid primary key default gen_random_uuid(),
  member_id           uuid not null references public.members(id) on delete cascade,
  kind                text not null default 'draft' check (kind in ('draft','signed')),
  file_path           text not null unique,
  file_name           text not null,
  size_bytes          integer,
  shared_with_member  boolean not null default false,
  uploaded_at         timestamptz not null default now(),
  uploaded_by         uuid references public.members(id) on delete set null
);
create index if not exists member_contract_files_member_idx on public.member_contract_files (member_id, uploaded_at desc);
alter table public.member_contract_files enable row level security;

-- ログインの守りを上げる（2026-12-18 尚樹「ポータルのパスワードのセキュリティ上げる」→「やって」）。
-- ログインに失敗した記録（/api/auth/login）。前はサーバーの一時的な記憶で数えていたので、
-- サーバーが入れ替わると数え直しになっていた。15分の中で、同じ IP から5回・同じメールに10回失敗したら止める。
-- 古い記録は、ログインのたびに1日より前のものを消す。
create table if not exists public.login_attempts (
  id     bigint generated always as identity primary key,
  ip     text,
  email  text,
  at     timestamptz not null default now()
);
create index if not exists login_attempts_ip_idx on public.login_attempts (ip, at desc);
create index if not exists login_attempts_email_idx on public.login_attempts (email, at desc);

-- ポータルは service role で読むので、ポリシーは作らない（公開キーからは読めない）
alter table public.login_attempts enable row level security;

select count(*) as "件数" from public.login_attempts;

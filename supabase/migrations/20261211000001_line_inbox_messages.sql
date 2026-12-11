-- お客様用の公式LINE（店舗 @372zzede／出張）に届いたメッセージを残す（2026-12-11 尚樹「頼むわ」）
--
-- 公式LINEのトークはスマホのアプリでしか見られず、ポータル（と Claude）から読めなかったため。
-- 受け口は /api/line/inbox/store・/api/line/inbox/onsite（スタッフ通知用の /api/line/webhook とは別）。
-- お客様が送った文をそのまま残す（個人の情報）。保存するのは
-- 誰から（LINE の userId と表示名）・いつ・種類・文（テキストのときだけ）・LINE のメッセージ番号 だけ。
-- 画像やファイルの中身は保存しない（種類だけ）。
--
-- 何回流しても安全（create table if not exists）。
create table if not exists public.line_inbox_messages (
  id               uuid primary key default gen_random_uuid(),
  account          text not null,                -- 'store'（店舗のLINE）／'onsite'（出張のLINE）
  webhook_event_id text not null unique,         -- LINE の webhookEventId（再送で二重にならないように）
  line_user_id     text,                         -- 送ってきた人の LINE userId（アカウントごとに別の値）
  display_name     text,                         -- LINE の表示名（取れたときだけ）
  message_type     text not null,                -- text / image / sticker / file など
  text             text,                         -- テキストのときの本文
  line_message_id  text,                         -- LINE のメッセージ番号
  sent_at          timestamptz not null,         -- お客様が送った時刻（LINE の timestamp）
  created_at       timestamptz not null default now()
);

create index if not exists line_inbox_messages_sent_at_idx on public.line_inbox_messages (sent_at desc);
create index if not exists line_inbox_messages_user_idx on public.line_inbox_messages (account, line_user_id, sent_at desc);

-- ポータルは service role で読むので、ポリシーは作らない（公開キーからは読めない）
alter table public.line_inbox_messages enable row level security;

-- 確認：表ができていれば、件数（はじめは 0）が出る
select count(*) as "件数" from public.line_inbox_messages;

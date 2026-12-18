-- WhatsApp（会社の番号の WhatsApp Business アプリ）のやりとりを残す（2026-12-18 尚樹「WhatsApp の API 取って組み込めないか」）
--
-- 受け口は /api/whatsapp/webhook（Meta の WhatsApp Cloud API の Webhook）。
-- 残すのは：お客さまの番号・向き（in＝お客さまから／out＝こちらから）・表示名・種類・文（テキストと説明文だけ）・時刻。
-- 画像・音声・ファイルの中身は保存しない（種類だけ）。グループのやりとりは届かない。
-- 新規のお客さま（/leads）の一覧が、ここから「WhatsApp」の行を作る。
--
-- 何回流しても安全（create table if not exists）。
create table if not exists public.whatsapp_messages (
  id             uuid primary key default gen_random_uuid(),
  wa_message_id  text not null unique,          -- WhatsApp のメッセージ番号（wamid…。送り直しで二重にならないように）
  wa_id          text not null,                 -- お客さまの WhatsApp の番号（数字だけ・国番号から）
  direction      text not null check (direction in ('in', 'out')),
  profile_name   text,                          -- お客さまの WhatsApp の名前（届いたときだけ）
  message_type   text not null,                 -- text / image / audio / document など
  text           text,                          -- 文（テキスト・ボタン・説明文）
  business_phone text,                          -- こちらの番号（どの番号に届いたか）
  sent_at        timestamptz not null,
  created_at     timestamptz not null default now()
);

create index if not exists whatsapp_messages_sent_at_idx on public.whatsapp_messages (sent_at desc);
create index if not exists whatsapp_messages_wa_idx on public.whatsapp_messages (wa_id, sent_at desc);

-- ポータルは service role で読むので、ポリシーは作らない（公開キーからは読めない）
alter table public.whatsapp_messages enable row level security;

-- 確認：表ができていれば、件数（はじめは 0）が出る
select count(*) as "件数" from public.whatsapp_messages;

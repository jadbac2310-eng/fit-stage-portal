-- 英語のお客さまの知らせを受け取る人（2026-12-19 尚樹「外人の通知はサムに、日本人の通知はあゆみに」）。
-- 英語のフォーム（入会の英語2枚・確認事項の英語の同意ボタン）から届いた知らせは、管理者＋この印の人へ。
-- 日本語のフォームは、今までどおり管理者＋notify_customer の人へ。
alter table public.members add column if not exists notify_customer_en boolean not null default false;

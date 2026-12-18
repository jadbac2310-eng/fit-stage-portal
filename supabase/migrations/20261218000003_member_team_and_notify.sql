-- 担当者のチームと、LINE の通知の受け持ち（2026-12-18 尚樹）
-- team: 'english' ＝ 英語トレーナーのチーム（サムがまとめる）。スケジュールの絞り込みに使う。
-- notify_recruit: トレーナー応募の通知を受け取る（サム）。
-- notify_customer: お客さまのお問い合わせ・体験予約・入会・同意の通知を受け取る（野口）。
-- 管理者には今までどおり届く（この2つは「足す」宛先）。
alter table public.members add column if not exists team text;
alter table public.members add column if not exists notify_recruit boolean not null default false;
alter table public.members add column if not exists notify_customer boolean not null default false;

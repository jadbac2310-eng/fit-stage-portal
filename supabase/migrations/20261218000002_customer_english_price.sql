-- 英語で受ける出張の料金（2026-12-18 尚樹「英語パーソナル値上げ 11,000円」「新しいお客様は今日から。既存は3月から」）
-- この日（日本時間）以降のレッスン・体験から、英語の出張の料金（1名60分 11,000円／体験 1名 11,000円・2名 15,000円）で計算する。
-- 空なら日本語の料金のまま。新しい英語のお客様は登録した日、今いる英語のお客様は 2027-03-01 を入れる。
alter table public.customers add column if not exists english_price_from date;
comment on column public.customers.english_price_from is '英語の出張の料金を使い始める日（日本時間）。空なら日本語の料金';

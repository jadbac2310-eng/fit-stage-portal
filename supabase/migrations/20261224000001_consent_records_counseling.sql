-- 2026-12-24 尚樹「日時は確定してるけど、目的とかを聞くフォームがない。カウンセリングシートを作って。同意書も込みに」
-- HPのカウンセリングシート（/counseling/・/en/counseling/。確認事項への同意込み）で書いてもらった中身を、
-- 同意の記録の1行に「見出し: 中身」の形で残す（体験の備考と同じ形。体験を登録・つなぐときに、そのまま備考へ入る）。
-- 何回流しても安全。

alter table public.consent_records add column if not exists counseling text;

select count(*) as "カウンセリングの列" from information_schema.columns
 where table_schema = 'public' and table_name = 'consent_records' and column_name = 'counseling';

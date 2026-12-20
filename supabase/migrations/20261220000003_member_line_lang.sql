-- ポータルから届く LINE を英語つきで受け取る人（2026-12-20 尚樹「外人には英語でライン飛ばしてあげたい」→ サム・カール・ルーク）。
-- 'en' のとき、知らせを AI で英語にして、英語の下に日本語を並べて送る（lib/line-english.ts）。空なら今までどおり日本語だけ。
alter table public.members add column if not exists line_lang text;

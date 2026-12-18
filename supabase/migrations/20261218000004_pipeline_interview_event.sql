-- 「トレーナー応募」の画面で面談の日時を保存したとき、スケジュールにも予定を作る（2026-12-18 サム・尚樹）。
-- 作った予定の id を持っておき、日時や参加者を直したときは同じ予定を直す・消したときは予定も消す。
alter table public.pipeline_entries add column if not exists interview_event_id uuid;

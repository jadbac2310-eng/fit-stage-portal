-- 応募者・新規のお客さま（/pipeline）：12月に届いたトレーナーの応募を最初に入れておく（2026-12-17）。
-- 先に 20261217000002_pipeline_entries.sql を流すこと。**2つは続けて流す**（間に /pipeline を開くと、Gmail から先に同じ人の行が
-- 入り、ここの面談の日時・状況が入らない。そのときは画面で手で入れる）。
-- 何回流しても安全（同じ鍵の行がもうあれば入れない＝on conflict do nothing）。電話番号は入れていない。
-- 状況（status）：new＝新規／contacted＝連絡済み／scheduled＝日程決定／interviewed＝面談済み。
-- 面談の日時を入れた行は interview_manual = true（ポータルのスケジュールから自動で上書きしない）。
insert into public.pipeline_entries
  (kind, source, dedupe_key, name, email, area, detail, first_at, contacted, interview_at, interview_manual, status)
values
  ('applicant', 'email',   'email:danielfrith78@gmail.com', 'Daniel Frith', 'danielfrith78@gmail.com',
   'Tokyo（英語）', 'info@ への直接のメール（履歴書つき）',
   '2026-12-10 08:23:00+09', true, '2026-12-21 10:00:00+09', true, 'scheduled'),
  ('applicant', 'hp_form', 'email:axelgimenezx@gmail.com', 'Axel Gimenez', 'axelgimenezx@gmail.com',
   'Kyoto（Sakyo-ku）・ワーキングホリデー', 'HP の応募フォーム',
   '2026-12-11 14:44:00+09', true, '2026-12-25 11:00:00+09', true, 'scheduled'),
  ('applicant', 'hp_form', 'email:syugo200357@gmail.com', '藤島秀伍', 'syugo200357@gmail.com',
   '東京都（北区）・日本国籍', 'HP の応募フォーム',
   '2026-12-13 12:24:00+09', true, '2026-12-16 15:00:00+09', true, 'interviewed'),
  ('applicant', 'hp_form', 'email:mertbedeloglu@gmail.com', 'Safa Mert Bedeloglu', 'mertbedeloglu@gmail.com',
   'Tokyo（Nakano-ku）・留学（週28時間まで）', 'HP の英語の応募フォーム。12/14 に2回連絡（12/18 10:00 を提案）、返事待ち',
   '2026-12-14 03:11:00+09', true, null, false, 'contacted'),
  ('applicant', 'hp_form', 'email:warnergiorgio@gmail.com', 'Yujiro Chajima', 'warnergiorgio@gmail.com',
   'Matsudo, Chiba・留学', 'HP の英語の応募フォーム。指導経験1年未満',
   '2026-12-17 10:39:00+09', false, null, false, 'new'),
  ('applicant', 'hp_form', 'email:andrewduncan77@gmail.com', 'Andrew Duncan', 'andrewduncan77@gmail.com',
   'Tokyo（Koto-ku）・配偶者ビザ', 'HP の英語の応募フォーム。12/17 に面談の案内を送り、「水曜の14時以降」と返事',
   '2026-12-17 14:47:00+09', true, null, false, 'contacted'),
  ('applicant', 'email',   'email:foxconnbrenten@gmail.com', 'Bren Escolar Pontanares', 'foxconnbrenten@gmail.com',
   'Kawasaki（東京の英語）', 'info@ への直接のメール',
   '2026-12-17 21:51:00+09', false, null, false, 'new'),
  ('applicant', 'instagram', 'manual:instagram-ayapoyo', 'あやぽよ（Instagram）', null,
   '女性トレーナー', 'Instagram から。面談 12/18 10:15 を提案（返事待ち）',
   '2026-12-16 12:00:00+09', true, '2026-12-18 10:15:00+09', true, 'scheduled')
on conflict (kind, dedupe_key) do nothing;

-- 確認：入った応募者
select name as "名前", status as "状況", interview_at as "面談" from public.pipeline_entries
 where kind = 'applicant' order by first_at;

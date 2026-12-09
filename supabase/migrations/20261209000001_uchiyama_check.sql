-- 内山大義さんの顧客が2つに分かれている件：① 確認だけ（何も変えない）
-- 2026-12-09 尚樹。12/1 に同意ボタン→体験レッスンを登録で「内山 大義」（メールなし）ができ、
-- 12/4 の入会フォームでメールが合わず「内山大義」がもう1人できた。
-- 名前（空白を除く）が「内山大義」の顧客を、登録の早い順に「残す方」「消す方」として出し、
-- それぞれにつながっている行の数を表にする。消す方の行は、② で残す方へ付け替える。

create temp table if not exists _uchiyama_check (what text, keep_rows bigint, remove_rows bigint);
truncate _uchiyama_check;

do $$
declare
  keep_id uuid;
  remove_id uuid;
  n int;
  r record;
  k bigint;
  m bigint;
begin
  select count(*) into n from public.customers
   where regexp_replace(full_name, '[[:space:]　]', '', 'g') = '内山大義';
  if n <> 2 then
    insert into _uchiyama_check values ('！内山大義さんの顧客が ' || n || ' 件（2件ではないので止めました）', null, null);
    return;
  end if;
  select id into keep_id from public.customers
   where regexp_replace(full_name, '[[:space:]　]', '', 'g') = '内山大義' order by created_at asc limit 1;
  select id into remove_id from public.customers
   where regexp_replace(full_name, '[[:space:]　]', '', 'g') = '内山大義' order by created_at desc limit 1;

  -- 顧客を指している列を、データベースから全部さがして数える
  for r in
    select c.conrelid::regclass::text as tbl, a.attname as col
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
     where c.contype = 'f' and c.confrelid = 'public.customers'::regclass
  loop
    execute format('select count(*) from %s where %I = $1', r.tbl, r.col) into k using keep_id;
    execute format('select count(*) from %s where %I = $1', r.tbl, r.col) into m using remove_id;
    if k + m > 0 then
      insert into _uchiyama_check values (r.tbl || '.' || r.col, k, m);
    end if;
  end loop;
  select count(*) into k from public.trial_lessons where pair_customer_id = keep_id;
  select count(*) into m from public.trial_lessons where pair_customer_id = remove_id;
  if k + m > 0 then insert into _uchiyama_check values ('trial_lessons.pair_customer_id（2人目）', k, m); end if;
end $$;

-- 1つ目の表：2人の顧客（上が残す方）
select case when row_number() over (order by created_at) = 1 then '残す' else '消す（②で）' end as "扱い",
       full_name as "名前", to_char(created_at at time zone 'Asia/Tokyo', 'MM/DD HH24:MI') as "登録",
       coalesce(nullif(email, ''), '（なし）') as "メール", phone_number as "電話",
       date_of_birth as "生年月日", status as "状況"
  from public.customers
 where regexp_replace(full_name, '[[:space:]　]', '', 'g') = '内山大義'
 order by created_at;

-- 2つ目の表：つながっている行の数（keep_rows＝残す方、remove_rows＝消す方。消す方の分は②で残す方へ移る）
select what as "つながっているもの", keep_rows as "残す方", remove_rows as "消す方" from _uchiyama_check;

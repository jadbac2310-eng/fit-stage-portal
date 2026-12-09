-- 内山大義さんの顧客が2つに分かれている件：② 1つにまとめる
-- 2026-12-09 尚樹「やろつ」。① の確認の表を見てから流す。
-- 残す方＝先に登録した「内山 大義」（12/1。体験・レッスンがつながっている）
-- 消す方＝あとから入会フォームでできた「内山大義」（12/4）
-- やること：
--   1. 消す方を指している行（レッスン・体験・回数券・入金・入会申込書・同意の記録など、データベースの外部キーを全部さがす）を残す方へ付け替える
--      （同じものが残す方にもあってぶつかる表は、消す方の行を消す。例：同じ担当者の歩合率）
--   2. 2人目として指している体験（pair_customer_id）と、請求書の完了の印（invoice_done）も付け替える
--   3. 消す方のメール・住所・生年月日を、残す方が空のときだけ入れる。電話は残す方のまま、消す方の番号が違えばメモに残す
--   4. 消す方を消す（つながっている行はもう無いので、何も一緒に消えない）
-- 2件ちょうどでなければ何もしない。何回流しても安全（2回目は「2件ではない」で止まる）。

do $$
declare
  keep_id uuid;
  remove_id uuid;
  n int;
  r record;
  b public.customers%rowtype;
begin
  select count(*) into n from public.customers
   where regexp_replace(full_name, '[[:space:]　]', '', 'g') = '内山大義';
  if n <> 2 then
    raise notice '内山大義さんの顧客が % 件。2件ではないので何もしません', n;
    return;
  end if;
  select id into keep_id from public.customers
   where regexp_replace(full_name, '[[:space:]　]', '', 'g') = '内山大義' order by created_at asc limit 1;
  select id into remove_id from public.customers
   where regexp_replace(full_name, '[[:space:]　]', '', 'g') = '内山大義' order by created_at desc limit 1;
  select * into b from public.customers where id = remove_id;

  -- 1. 外部キーで指している行を付け替える
  for r in
    select c.conrelid::regclass::text as tbl, a.attname as col
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
     where c.contype = 'f' and c.confrelid = 'public.customers'::regclass
  loop
    begin
      execute format('update %s set %I = $1 where %I = $2', r.tbl, r.col, r.col) using keep_id, remove_id;
    exception when unique_violation then
      execute format('delete from %s where %I = $1', r.tbl, r.col) using remove_id;
    end;
  end loop;

  -- 2. 外部キーの無い列
  update public.trial_lessons set pair_customer_id = keep_id where pair_customer_id = remove_id;
  if to_regclass('public.invoice_done') is not null then
    delete from public.invoice_done d where d.bill_key = remove_id::text
       and exists (select 1 from public.invoice_done x where x.bill_key = keep_id::text and x.month = d.month);
    update public.invoice_done set bill_key = keep_id::text where bill_key = remove_id::text;
  end if;

  -- 4. 消す方を消す（先に消してから、残す方へ情報を入れる）
  delete from public.customers where id = remove_id;

  -- 3. 残す方が空の所だけ、消す方の情報で埋める
  update public.customers k set
    email         = coalesce(nullif(k.email, ''), nullif(b.email, ''), k.email),
    address       = coalesce(nullif(k.address, ''), nullif(b.address, '')),
    date_of_birth = coalesce(k.date_of_birth, b.date_of_birth),
    agreed_to_terms = k.agreed_to_terms or coalesce(b.agreed_to_terms, false),
    note = case
      when nullif(b.phone_number, '') is not null and coalesce(k.phone_number, '') <> b.phone_number
        then concat_ws(E'\n', nullif(k.note, ''), '入会フォームの電話: ' || b.phone_number || '（2026-12-09 に重複をまとめたとき）')
      else k.note end,
    updated_at = now()
  where k.id = keep_id;
end $$;

-- 確認：「内山」の顧客が1件だけ、メール・住所が入っていれば OK
select full_name as "名前", to_char(created_at at time zone 'Asia/Tokyo', 'MM/DD') as "登録",
       coalesce(nullif(email, ''), '（なし）') as "メール", phone_number as "電話",
       left(coalesce(address, ''), 12) as "住所（頭）", date_of_birth as "生年月日", status as "状況",
       (select count(*) from public.trial_lessons t where t.customer_id = c.id) as "体験",
       (select count(*) from public.lessons l where l.customer_id = c.id) as "レッスン"
  from public.customers c
 where regexp_replace(full_name, '[[:space:]　]', '', 'g') = '内山大義';

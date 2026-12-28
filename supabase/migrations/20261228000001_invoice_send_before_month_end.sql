-- 請求書の送付日を「月末のN日前」でも持てるようにする（2026-12-28 尚樹）
-- invoice_send_day：1〜31 = 毎月その日／-1〜-7 = 月末のN日前（-3 なら 31日の月は28日）
-- 何回流しても同じ結果になる。
alter table public.customers drop constraint if exists customers_invoice_send_day_check;
alter table public.customers add constraint customers_invoice_send_day_check
  check (invoice_send_day is null or (invoice_send_day between 1 and 31) or (invoice_send_day between -7 and -1));

-- 株式会社 井上塗装店：末締め・当月末払い。請求書を送る日の知らせは月末の3日前。
update public.customers
   set payment_due_month = 'same', payment_due_day = null, invoice_send_day = -3, updated_at = now()
 where id = '21f99757-54e6-4237-a8db-15f95d97da31';

-- 11月分は、当月末（11/30）がもう過ぎているので、12月分と同じ 12/31 にする
insert into public.invoice_due_dates (customer_id, month, due_date, updated_at)
values ('21f99757-54e6-4237-a8db-15f95d97da31', '2026-11', date '2026-12-31', now())
on conflict (customer_id, month) do update set due_date = excluded.due_date, updated_at = now();

-- 確認
select billing_name, payment_due_month, payment_due_day, invoice_send_day,
       (select string_agg(month || '→' || due_date::text, ' / ' order by month) from public.invoice_due_dates d where d.customer_id = c.id) as 月ごとの期限
  from public.customers c where id = '21f99757-54e6-4237-a8db-15f95d97da31';

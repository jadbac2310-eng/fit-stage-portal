-- ポータルに入れる人の印（lib/portal-gate.ts）を、今あるログイン用アカウントに付ける。2027-01-01
-- 印の無いアカウント（担当者として登録の無い人）は、どの画面も開けない。何度流しても同じ（もう印のある人は変えない）。
-- すぐ当てられるパスワードのままの人は must_set（次に開いたとき、自分のパスワードを決める画面が出る）。
-- ※ このSQLを流す前に新しいコードを公開すると、全員が入れなくなる。先にこちらを流す。
update auth.users u
   set raw_app_meta_data = coalesce(u.raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('portal',
         case
           when exists (
             select 1 from unnest(array['000000','111111','123456','12345678','123456789','654321','123123','112233','password','fitstage','fitstage123','0000','1234','1','0']) w
              where u.encrypted_password = extensions.crypt(w, u.encrypted_password)
           ) then 'must_set'
           when m.is_admin then 'admin'
           else 'staff'
         end)
  from public.members m
 where m.auth_user_id = u.id
   and not (coalesce(u.raw_app_meta_data, '{}'::jsonb) ? 'portal');

-- 使っていないアカウントを止める（3か月近く入っていない・一度も入っていない人）。
-- 戻すときは、ポータルの「トレーナー・スタッフ」の編集で、管理者がパスワードを入れ直す。
update auth.users u
   set banned_until = '2099-01-01T00:00:00Z'
  from public.members m
 where m.auth_user_id = u.id
   and u.banned_until is null
   and regexp_replace(m.name, '\s|　', '', 'g') in ('植田啓太', '中村優太', '平田崇明');

select m.name, u.raw_app_meta_data ->> 'portal' as portal, u.banned_until is not null as stopped
  from auth.users u left join public.members m on m.auth_user_id = u.id
 order by 2, 1;

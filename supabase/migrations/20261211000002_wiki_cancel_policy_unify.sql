-- ハンドブック：キャンセル規定の言い方をHPとそろえる（2026-12-11 尚樹「キャンセル規定を統一」）
-- 正しい規定：前日21時までのご連絡で無料（店舗・出張とも）／それ以降のキャンセル・無断キャンセルは1回分の消化。
-- 期限（前日21時）はもう合っている。足すのは「店舗・出張とも」と「無断キャンセル」の言葉だけ。
-- 何回流しても大丈夫（直したあとの文には、置きかえる前の文が残らない）。

-- 1) お客さま対応のルール：キャンセルの表
update public.wiki_pages
   set content = replace(replace(content,
         '| 前日21時まで | 無料 |',
         '| 前日21時まで（店舗・出張とも） | 無料 |'),
         '| それ以降（前日21時を過ぎてから・当日） | 回数券1回分を消化。ポータルでは「当日キャンセル」で記録 |',
         '| それ以降（前日21時を過ぎてから・当日）・無断キャンセル | 回数券1回分を消化。ポータルでは「当日キャンセル」で記録 |'),
       updated_at = now()
 where slug = 'customer-rules'
   and (content like '%| 前日21時まで | 無料 |%'
     or content like '%| それ以降（前日21時を過ぎてから・当日） | 回数券1回分を消化%');

-- 2) 回数券のすすめ方：買う前に伝えること
update public.wiki_pages
   set content = replace(content,
         'キャンセルの決まり（前日21時まで無料。それ以降は1回分を消化）',
         'キャンセルの決まり（前日21時まで無料。店舗・出張とも。それ以降のキャンセル・無断キャンセルは1回分を消化）'),
       updated_at = now()
 where slug = 'pass-guide'
   and content like '%キャンセルの決まり（前日21時まで無料。それ以降は1回分を消化）%';

-- 3) 回数券のすすめ方・レッスンの記録と引き継ぎ：「当日キャンセル」が何かを添える
update public.wiki_pages
   set content = replace(content,
         '「当日キャンセル」は消費する',
         '「当日キャンセル」（前日21時を過ぎてからのキャンセル・無断キャンセル）は消費する'),
       updated_at = now()
 where slug = 'pass-guide'
   and content like '%「当日キャンセル」は消費する%';

update public.wiki_pages
   set content = replace(content,
         '- 「当日キャンセル」＝消費する',
         '- 「当日キャンセル」（前日21時を過ぎてからのキャンセル・無断キャンセル）＝消費する'),
       updated_at = now()
 where slug in ('lesson-handover', 'customer-rules')
   and content like '%- 「当日キャンセル」＝消費する%';

-- 確認：古い言い方が残っていないか（3行とも 0 ならOK）、新しい言い方が入ったか
select '古い言い方（表の無料の行）' as "確認", count(*) as "件数" from public.wiki_pages where content like '%| 前日21時まで | 無料 |%'
union all select '古い言い方（回数券のすすめ方）', count(*) from public.wiki_pages where content like '%それ以降は1回分を消化）%'
union all select '古い言い方（当日キャンセル＝消費）', count(*) from public.wiki_pages where content like '%「当日キャンセル」＝消費する%' or content like '%「当日キャンセル」は消費する%'
union all select '前日24時が残っているページ', count(*) from public.wiki_pages where content like '%前日24時%'
union all select '新しい言い方が入ったページ', count(*) from public.wiki_pages where content like '%無断キャンセル%';

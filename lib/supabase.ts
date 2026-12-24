import { createClient, type PostgrestError } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { VIEW_AS_COOKIE, VIEW_AS_BLOCK_MESSAGE } from "./view-as";

// Session-aware client for server components, route handlers, server actions
export async function createAuthClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Server Component からの呼び出しではクッキーの書き込みは無視される
          }
        },
      },
    }
  );
}

/**
 * 代表が「トレーナーの見え方」で見ているあいだは、書き込み（GET・HEAD 以外）を送らない（lib/view-as.ts）。
 * データベースの書き込みは全部この入口を通るので、ボタンごとに止めなくても、見え方の確認中に何かが変わることはない。
 * cron・Webhook など、リクエストのクッキーが無いところでは今までどおり。
 */
const guardedFetch: typeof fetch = async (input, init) => {
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    let viewing = false;
    try { viewing = !!(await cookies()).get(VIEW_AS_COOKIE)?.value; } catch { /* リクエストの外（cron など） */ }
    if (viewing) {
      return new Response(JSON.stringify({ message: VIEW_AS_BLOCK_MESSAGE, code: "VIEW_AS", msg: VIEW_AS_BLOCK_MESSAGE }), {
        status: 403, headers: { "content-type": "application/json" },
      });
    }
  }
  return fetch(input, init);
};

// Admin client for DB + Auth Admin API (service role, bypasses RLS)
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: guardedFetch } }
  );
}

// Supabase の API は 1回のリクエストで最大1000行までしか返さない。
// 1000行を超えても「エラーは出ず、古いぶんが黙って消える」ので、
// レッスンや入金が増えてくると売上・請求・歩合の合計が静かに合わなくなる。
// そうならないように、1000行ずつ最後まで読み切る。
export const ROWS_PER_PAGE = 1000;
// 無限ループの保険（20万行）。実データでここに当たることはない
const MAX_PAGES = 200;
// 2ページ目以降をまとめて投げる枚数。多すぎるとSupabase側を一気に叩くので控えめに
const PAGES_AT_ONCE = 4;

type PageResult<T> = { data: T[] | null; error: PostgrestError | null };

/**
 * テーブル全件を 1000 行ずつ読み切る。
 *
 * ※ 並び順は必ず最後に id を足して一意に決めること。
 *    同じ日付で並べているだけだと、ページの境目で同じ行が二重に来たり抜けたりする。
 */
export async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<PageResult<T>>,
): Promise<PageResult<T>> {
  const all: T[] = [];
  let next = 0;
  // 1ページずつ順番に待つと、行数が増えるほど待ち時間がそのまま足し算になる。
  // 2ページ目からは PAGES_AT_ONCE 枚まとめて投げて、往復の回数を減らす。
  // 最後のまとまりで空振りが出ても、行数は 0 件で返るだけなので害はない。
  while (next < MAX_PAGES) {
    const count = next === 0 ? 1 : Math.min(PAGES_AT_ONCE, MAX_PAGES - next);
    const results = await Promise.all(
      Array.from({ length: count }, (_, k) => {
        const from = (next + k) * ROWS_PER_PAGE;
        return page(from, from + ROWS_PER_PAGE - 1);
      }),
    );
    for (const { data, error } of results) {
      if (error) return { data: null, error };
      all.push(...(data ?? []));
    }
    // 最後のページが埋まりきっていなければ、そこで全部読み終えている
    const last = results[results.length - 1];
    if ((last.data?.length ?? 0) < ROWS_PER_PAGE) break;
    next += count;
  }
  return { data: all, error: null };
}

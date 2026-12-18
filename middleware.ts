import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = [
  "/login",
  "/api/auth/login",
  "/api/reserve-webhook", // HPの体験予約フォーム（x-webhook-secret で検証）
  "/api/join-webhook",   // HPの入会申し込みフォーム（x-webhook-secret で検証）
  "/api/recruit-webhook", // HPの英語トレーナー応募フォーム（x-webhook-secret で検証・LINE通知のみ）
  "/api/contact-webhook", // HPのお問い合わせフォーム（x-webhook-secret で検証・LINE通知のみ）
  "/api/consent-webhook", // HPの確認事項のページの「同意する」ボタン（x-webhook-secret で検証・同意の記録とLINE通知）
  "/api/line/webhook",   // LINE Webhook（署名で検証）
  "/api/line/inbox/",    // お客様用の公式LINE（店舗・出張）の Webhook（アカウントごとの署名で検証・保存だけ）
  "/api/whatsapp/webhook", // WhatsApp Business（Cloud API）の Webhook（Meta の署名か ?key= で検証・保存だけ）
  "/api/line/login",     // LINE通知からの自動ログイン（署名トークンで検証）
  "/api/cron/",          // Cron（CRON_SECRET で検証）
  "/trial-confirm",      // お客様が体験の確定メールの「予約を確認しました」から開く（署名つきリンクで検証）
  "/survey",             // お客様がアンケートのリンクから開く（リンクの合言葉で1回分だけ。lib/surveys.ts）
];

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // ログインしているかの確認。getUser() は毎回 Supabase の認証サーバーへ問い合わせるので、
  // 画面を開くたびに往復1回ぶん待っていた（2026-12-01 尚樹「スピード感を」）。
  // getClaims() は、署名の鍵が公開鍵方式なら手元で確かめて終わる（そうでなければ今までどおり getUser() と同じ問い合わせ）。
  // 期限切れが近いときのセッションの更新は、getClaims() の中でも今までどおり行われる。
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims?.sub ? { id: data.claims.sub } : null;

  const { pathname } = request.nextUrl;
  if (!user && !PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    const redirectResponse = NextResponse.redirect(url);
    // getClaims() で更新されたセッションクッキーをリダイレクトにも引き継ぐ。
    // これを怠るとブラウザとサーバーのトークンがずれ、セッションが早期終了しうる（＝突然ログアウト）。
    supabaseResponse.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
    return redirectResponse;
  }

  return supabaseResponse;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|robots.txt|sitemap.xml|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|woff2?|ttf|eot)).*)"],
};

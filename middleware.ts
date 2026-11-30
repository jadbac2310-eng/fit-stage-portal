import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = [
  "/login",
  "/api/auth/login",
  "/api/consultation-webhook",
  "/api/reserve-webhook", // HPの体験予約フォーム（x-webhook-secret で検証）
  "/api/join-webhook",   // HPの入会申し込みフォーム（x-webhook-secret で検証）
  "/api/recruit-webhook", // HPの英語トレーナー応募フォーム（x-webhook-secret で検証・LINE通知のみ）
  "/api/contact-webhook", // HPのお問い合わせフォーム（x-webhook-secret で検証・LINE通知のみ）
  "/api/consent-webhook", // HPの確認事項のページの「同意する」ボタン（x-webhook-secret で検証・同意の記録とLINE通知）
  "/api/line/webhook",   // LINE Webhook（署名で検証）
  "/api/line/login",     // LINE通知からの自動ログイン（署名トークンで検証）
  "/api/cron/",          // Cron（CRON_SECRET で検証）
  "/trial-confirm",      // お客様が体験の確定メールの「予約を確認しました」から開く（署名つきリンクで検証）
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

  const { data: { user } } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  if (!user && !PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    const redirectResponse = NextResponse.redirect(url);
    // getUser() で更新されたセッションクッキーをリダイレクトにも引き継ぐ。
    // これを怠るとブラウザとサーバーのトークンがずれ、セッションが早期終了しうる（＝突然ログアウト）。
    supabaseResponse.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
    return redirectResponse;
  }

  return supabaseResponse;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|robots.txt|sitemap.xml|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|woff2?|ttf|eot)).*)"],
};

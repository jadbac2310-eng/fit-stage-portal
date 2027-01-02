/**
 * ポータルに入れる人かどうかの決まり（2027-01-01。計算だけのファイル。入口は middleware.ts）。
 *
 * Supabase は、設定しだいで知らない人でも自分でアカウントを作れる。前は「ログインしているか」だけを見ていたので、
 * 担当者でない人でも一部の画面（お客様の記入・顧客など）が開けた。
 * そこで、ログイン用アカウントの app_metadata.portal（サーバーの鍵でしか書けない。本人は変えられない）に印を付ける：
 *   staff … 担当者／staff_mfa … 受付の担当（サム・野口。2段階認証が要る。2027-01-02）／admin … 管理者（2段階認証が要る）／must_set … 最初のパスワードのまま（自分で決めるまで使えない）
 * 印の無いアカウントは、どの画面も開けない。印はログインの情報（JWT）に入るので、画面を開くたびの問い合わせは増えない。
 */
export type PortalState = "staff" | "staff_mfa" | "admin" | "must_set";

export function toPortalState(v: unknown): PortalState | undefined {
  return v === "staff" || v === "staff_mfa" || v === "admin" || v === "must_set" ? v : undefined;
}

/** app_metadata から印を読む */
export function portalStateOf(meta: unknown): PortalState | undefined {
  return toPortalState((meta as { portal?: unknown } | null | undefined)?.portal);
}

export const FIRST_PASSWORD_PATH = "/first-password";

/** ログインしていれば、印が何でも通す場所（ここを止めると、先へ進めなくなる） */
const ALWAYS = ["/mfa", FIRST_PASSWORD_PATH, "/api/auth/logout", "/api/version"];
export function isAlwaysAllowed(pathname: string): boolean {
  return ALWAYS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** 通すなら null、通さないなら送り先 */
export function gateRedirect(state: PortalState | undefined, opts: { aal2: boolean; adminMfa: boolean }): string | null {
  if (!state) return "/login";
  if (state === "must_set") return FIRST_PASSWORD_PATH;
  if ((state === "admin" || state === "staff_mfa") && opts.adminMfa && !opts.aal2) return "/mfa";
  return null;
}

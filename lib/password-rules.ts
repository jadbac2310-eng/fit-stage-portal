/**
 * ポータルのパスワードの決まり。
 * 2026-12-18 尚樹「パスワードのセキュリティ上げる」→ 12文字以上。
 * 2026-12-23 尚樹「6桁でもできるように」→ 6文字以上 →
 * 同日「数字1文字でも何でも OK にしておいて」→ 1文字以上なら何でもよい（ほかの決まりも外した）。
 * 画面（members-client.tsx・アカウントの画面）とサーバー（actions）の両方がここを使う。
 * ログインのしくみ（Supabase Auth）の側にも長さの決まりがあり、そちらで断られたときはその理由が画面に出る。
 */
export const PASSWORD_MIN = 1;

/** 問題があれば日本語の理由、無ければ null */
export function passwordProblem(pw: string, _email?: string | null): string | null {
  void _email;
  if ((pw ?? "").length < PASSWORD_MIN) return "パスワードを入力してください";
  return null;
}

/**
 * ポータルのパスワードの決まり（2026-12-18 尚樹「パスワードのセキュリティ上げる」→ 12文字以上。
 * 2026-12-23 尚樹「6桁でもできるように」→ 6文字以上）。
 * 新しく決めるとき・変えるときだけ見る（今のパスワードのままでもログインはできる）。
 * 画面（members-client.tsx・アカウントの画面）とサーバー（actions）の両方がここを使う。
 */
export const PASSWORD_MIN = 6;

/** 問題があれば日本語の理由、無ければ null */
export function passwordProblem(pw: string, email?: string | null): string | null {
  const p = pw ?? "";
  if (p.length < PASSWORD_MIN) return `パスワードは${PASSWORD_MIN}文字以上で入力してください`;
  if (/^(.)\1+$/.test(p)) return "同じ文字だけのパスワードは使えません";
  const local = (email ?? "").split("@")[0]?.toLowerCase();
  if (local && local.length >= 4 && p.toLowerCase().includes(local)) return "メールアドレスの一部を含むパスワードは使えません";
  if (/^(?:password|passw0rd|fitstage|fit-stage|1234567890|qwertyuiop)/i.test(p)) return "推測されやすいパスワードは使えません";
  return null;
}

/**
 * ポータルのパスワードの決まり（画面とサーバーの両方がここを使う）。
 * 2026-12-18 12文字以上 → 12/23 尚樹「何でも OK」で1文字以上 →
 * 2027-01-01 尚樹「最初は123456でいいけど、最初に使う人に決めてもらう」（14人中11人が 000000・123456 のような形だったため）：
 *   ・管理者がほかの人に付ける「最初のパスワード」＝6文字以上なら何でもよい（initialPasswordProblem）
 *   ・本人が決めるパスワード＝8文字以上で、すぐ当てられるものは断る（passwordProblem）
 */
export const INITIAL_PASSWORD_MIN = 6;
export const PASSWORD_MIN = 8;

const COMMON = ["password", "passw0rd", "qwerty", "fitstage", "iloveyou", "letmein", "welcome", "asdfgh"];

/** 1つずつ増える・減るだけの並び（abcdefgh・87654321） */
function isSequence(s: string): boolean {
  const d = s.charCodeAt(1) - s.charCodeAt(0);
  if (d !== 1 && d !== -1) return false;
  for (let i = 2; i < s.length; i++) if (s.charCodeAt(i) - s.charCodeAt(i - 1) !== d) return false;
  return true;
}

/** 管理者が付ける最初のパスワード。問題があれば日本語の理由、無ければ null */
export function initialPasswordProblem(pw: string): string | null {
  if (!pw) return "パスワードを入力してください";
  if (pw.length < INITIAL_PASSWORD_MIN) return "パスワードは6文字以上で入力してください";
  return null;
}

/** 本人が決めるパスワード。問題があれば日本語の理由、無ければ null */
export function passwordProblem(pw: string, email?: string | null): string | null {
  if (!pw) return "パスワードを入力してください";
  if (pw.length < PASSWORD_MIN) return "パスワードは8文字以上にしてください";
  const s = pw.toLowerCase();
  if (new Set(s).size === 1) return "同じ文字だけのパスワードは使えません";
  if (/^\d+$/.test(s)) return "数字だけのパスワードは使えません。英字も入れてください";
  if (isSequence(s) || COMMON.some((w) => s.includes(w))) return "推測されやすいパスワードは使えません";
  const local = (email ?? "").split("@")[0].toLowerCase();
  if (local.length >= 4 && s.includes(local)) return "メールアドレスの一部を含むパスワードは使えません";
  return null;
}

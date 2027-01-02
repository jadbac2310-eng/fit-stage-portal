/** 2段階認証の設定の画面（/mfa）の小さな決まり。計算だけのファイル（2027-01-02） */

export type MfaDevice = "iphone" | "android" | "pc";

/** 開いている端末。スマホ1台で設定する人には QR を出さない（自分の画面は自分で読み取れないため） */
export function deviceOf(ua: string): MfaDevice {
  if (/iPhone|iPad|iPod/i.test(ua)) return "iphone";
  if (/Android/i.test(ua)) return "android";
  return "pc";
}

/** 登録の途中の人を「続きから」にできる時間 */
const PENDING_MS = 60 * 60 * 1000;

/**
 * 認証アプリへ切り替えている間に画面が読み込み直されても、続きから6桁を入れられるように、
 * 1時間以内に始めて、まだ確かめていない登録のいちばん新しいものを返す（キーそのものは二度と出せない）。
 */
export function pendingFactorId(
  factors: { id: string; factor_type?: string; status?: string; created_at?: string }[], now = Date.now(),
): string | null {
  const list = factors
    .filter((f) => f.factor_type === "totp" && f.status === "unverified" && f.created_at && now - Date.parse(f.created_at) < PENDING_MS)
    .sort((a, b) => Date.parse(b.created_at!) - Date.parse(a.created_at!));
  return list[0]?.id ?? null;
}

/** 登録用のキーを4文字ずつに区切って見せる（写すときに読みやすく） */
export function groupKey(secret: string): string {
  return secret.replace(/(.{4})(?=.)/g, "$1 ");
}

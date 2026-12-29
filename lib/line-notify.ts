import { getMembers, type Member } from "./members";
import { pushLineMessage } from "./line";
import { createAdminClient } from "./supabase";

const JST = 9 * 3600 * 1000;

// ポータルのURL（環境変数 APP_URL で上書き可。末尾に path を付与）
export function portalUrl(path = ""): string {
  const base = (process.env.APP_URL || "https://fit-stage-portal.vercel.app").replace(/\/$/, "");
  return base + path;
}

/** ISO(UTC)文字列を日本時間の 'YYYY-MM-DD' にする */
export function jstDateStr(iso: string | number | Date = Date.now()): string {
  const t = typeof iso === "number" ? iso : new Date(iso).getTime();
  return new Date(t + JST).toISOString().slice(0, 10);
}
/** ISO(UTC)文字列を日本時間の 'HH:MM' にする */
export function jstTimeStr(iso: string): string {
  const d = new Date(new Date(iso).getTime() + JST);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}
const WD = ["日", "月", "火", "水", "木", "金", "土"];
export function jstDateLabel(iso: string): string {
  const d = new Date(new Date(iso).getTime() + JST);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WD[d.getUTCDay()]})`;
}

// ─── 従業員向け通知のON/OFF ────────────────────────────
// LINE公式アカウントの無料枠は月200通（カウントは「送信回数 × 送った人数」）。
// フリープランは超過しても課金されず、代わりに配信できなくなるため通数の管理が要る。
// 毎朝のまとめは2026-07-29に廃止（管理者向け「全員のスケジュール」だけで月約60通を消費し、
// ポータルを開けば見られる情報だったため）。残りは既定ON、止めたい種類だけ "off" にする。
//   LINE_NOTIFY_REMINDER … 開始30分前のリマインド（月100通強）
//   LINE_NOTIFY_INSTANT  … 予定の追加/変更/削除/参加者追加の即時通知
//   LINE_NOTIFY_LESSON   … 他の人がレッスン/体験を登録したときの管理者への通知
//   LINE_NOTIFY_CELEBRATE… 成約が出たときの全員へのお知らせ（月に数通）
// ※ webhookの応答メッセージ(reply)は無料枠の対象外なので、この設定の影響を受けない。
export type StaffNotifyKind = "reminder" | "instant" | "daily" | "lesson" | "celebrate";

const STAFF_NOTIFY_ENV: Record<StaffNotifyKind, string> = {
  reminder: "LINE_NOTIFY_REMINDER",
  instant:  "LINE_NOTIFY_INSTANT",
  daily:    "LINE_NOTIFY_DAILY",
  lesson:   "LINE_NOTIFY_LESSON",
  celebrate: "LINE_NOTIFY_CELEBRATE",
};

export function staffNotifyEnabled(kind: StaffNotifyKind): boolean {
  return (process.env[STAFF_NOTIFY_ENV[kind]] ?? "").trim().toLowerCase() !== "off";
}

/** 従業員向け通知が1種類でも有効か（全部 "off" ならLINE連携カード自体を出さない） */
export function anyStaffNotifyEnabled(): boolean {
  return (Object.keys(STAFF_NOTIFY_ENV) as StaffNotifyKind[]).some(staffNotifyEnabled);
}

/**
 * その担当者にLINE通知を送ってよいか。
 *
 * 宛先の判定はここ1か所に集約する（通知の種類ごとに書くと、新しい通知を足したときに
 * 「この人だけ止めたい」が効かなくなるため）。
 *   ・LINE連携していない → 送れない
 *   ・担当者マスタで「LINE通知を送る」をオフにしている → 送らない
 */
export function canNotifyByLine(m: Pick<Member, "lineUserId" | "lineNotify">): boolean {
  return !!m.lineUserId && m.lineNotify !== false;
}

/**
 * HP から届く知らせの宛先（2026-12-18 尚樹「トレーナー応募はサムに、お客さん関係はあいみ（野口）に」）。
 * 環境変数（RECRUIT_NOTIFY_MEMBER_IDS など）で明示していればその人たち、無ければ管理者全員。
 * それに、担当者マスタで「通知を受け取る」にした人を足す（recruit＝トレーナー応募、customer＝お客さま）。
 * LINE を連携していない人には届かない（canNotifyByLine）。
 */
export function hpNotifyTargets<T extends Pick<Member, "id" | "isAdmin" | "lineUserId" | "lineNotify"> & Partial<Pick<Member, "notifyRecruit" | "notifyCustomer" | "notifyCustomerEn">>>(
  members: T[],
  topic: "recruit" | "customer",
  envVar: string,
  /**
   * お客さまの知らせの言語（2026-12-19 尚樹「外人の通知はサムに、日本人の通知はあいみに」）。英語は notifyCustomerEn の人、日本語は notifyCustomer の人へ。
   * "both" は、日本語のフォームなのに日本語の字が1つも無い送信（英語のお客様かもしれない）。両方の人へ送る（同日 尚樹「ややこしいやつは2人ともに送って、2人で相談の上」）。
   */
  lang: "ja" | "en" | "both" = "ja",
): T[] {
  const explicit = (process.env[envVar] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return members.filter((m) => {
    if (!canNotifyByLine(m)) return false;
    const base = explicit.length > 0 ? explicit.includes(m.id) : m.isAdmin;
    const extra = topic === "recruit"
      ? m.notifyRecruit === true
      : lang === "both" ? (m.notifyCustomerEn === true || m.notifyCustomer === true)
      : lang === "en" ? m.notifyCustomerEn === true : m.notifyCustomer === true;
    return base || extra;
  });
}

/**
 * 宛先に、お客様が指名したトレーナーを足す（2026-12-29 尚樹「サム指名で庄内の体験が来たのに、俺にしか届かへん。あいみとサムにも」）。
 * LINE を連携していない人・もう宛先に入っている人は足さない。
 */
export function withNominatedTrainer<T extends Pick<Member, "id" | "lineUserId" | "lineNotify">>(
  targets: T[],
  members: T[],
  nominatedId: string | null | undefined,
): T[] {
  if (!nominatedId || targets.some((m) => m.id === nominatedId)) return targets;
  const m = members.find((x) => x.id === nominatedId);
  return m && canNotifyByLine(m) ? [...targets, m] : targets;
}

/** ひらがな・カタカナ・漢字が1字でもあれば true（全角・半角とも） */
export function hasJapaneseText(...parts: (string | null | undefined)[]): boolean {
  return /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uff66-\uff9f]/.test(parts.filter(Boolean).join(" "));
}

/**
 * 日本語のフォームから届いた知らせの宛先の言語。お客様が書いた欄（お名前・本文など）に日本語の字が1つも無ければ "both"
 * （英語のお客様かもしれないので、日本語の担当と英語の担当の両方へ。知らせの文にも、そう書き添える）。
 */
export function japaneseFormLang(...parts: (string | null | undefined)[]): "ja" | "both" {
  return hasJapaneseText(...parts) ? "ja" : "both";
}

/** "both" のときに知らせの最後に足す1行 */
export const BOTH_LANG_NOTE = "※ 日本語の字が無い送信です。英語のお客様かもしれません。あいみさんとサムさんで相談して、担当を決めてください。";

/**
 * memberIds のうち LINE連携済みの人へテキストを送信（best-effort・例外を投げない）。
 * text に関数を渡すと担当者ごとに本文を生成できる（自動ログインリンクの埋め込み等に使う）。
 * kind を分けておくと、通数が気になる種類だけ環境変数で止められる。
 */
export async function notifyMembersByLine(
  memberIds: string[],
  text: string | ((m: Member) => string),
  membersCache?: Member[],
  kind: StaffNotifyKind = "instant",
): Promise<void> {
  if (!staffNotifyEnabled(kind)) return;
  try {
    const ids = Array.from(new Set(memberIds.filter(Boolean)));
    if (ids.length === 0) return;
    const members = membersCache ?? (await getMembers());
    const targets = members.filter((m) => ids.includes(m.id) && canNotifyByLine(m));
    await Promise.all(targets.map((m) => pushLineMessage(m.lineUserId!, typeof text === "function" ? text(m) : text)));
  } catch (e) {
    console.error("[line] notifyMembersByLine 失敗", e);
  }
}

/**
 * 管理者へ送る即時通知（best-effort）。
 *
 * 宛先は「LINE連携済みの管理者」。管理者を増やしたらそのまま届くようにしたいので、
 * 送信先は環境変数で固定せず is_admin を見る。
 * きっかけを作った本人（exceptMemberId）には送らない（自分の操作が自分に返ってこないように）。
 */
export async function notifyAdminsByLine(
  text: string | ((m: Member) => string),
  opts: { exceptMemberId?: string; kind?: StaffNotifyKind } = {},
): Promise<void> {
  const kind = opts.kind ?? "instant";
  if (!staffNotifyEnabled(kind)) return;
  try {
    const members = await getMembers();
    const ids = members.filter((m) => m.isAdmin && m.id !== opts.exceptMemberId).map((m) => m.id);
    await notifyMembersByLine(ids, text, members, kind);
  } catch (e) {
    console.error("[line] notifyAdminsByLine 失敗", e);
  }
}

// ─── 送信済みログ（重複送信の防止） ────────────────────
/** kind と ref 群について、送信済みの "ref__memberId" の集合を返す */
export async function fetchSentKeys(kind: string, refs: string[]): Promise<Set<string>> {
  if (refs.length === 0) return new Set();
  const { data, error } = await createAdminClient()
    .from("line_notifications").select("ref, member_id").eq("kind", kind).in("ref", refs);
  if (error || !data) return new Set();
  return new Set((data as { ref: string; member_id: string }[]).map((r) => `${r.ref}__${r.member_id}`));
}
export async function markSent(kind: string, ref: string, memberId: string): Promise<void> {
  try {
    await createAdminClient().from("line_notifications")
      .upsert({ kind, ref, member_id: memberId }, { onConflict: "kind,ref,member_id", ignoreDuplicates: true });
  } catch (e) {
    console.error("[line] markSent 失敗", e);
  }
}

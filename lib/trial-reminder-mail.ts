import { getTrialLessons } from "./trial-lessons";
import { getCustomer } from "./customers";
import { getStores } from "./stores";
import { parseTrialNote } from "./trial-note";
import { isOnsiteTrialPrice, isEnglishPriceOn } from "./commissions-types";
import {
  storeForTrial, isPair, jstSlotLabel, confirmMailHtml, CONFIRM_BUTTON_LINE,
  OWNER_NAME, FITSTAGE_TEL, STORE_LINE_URL, ONSITE_LINE_URL, type StoreInfo,
  CONFIRM_BUTTON_LINE_EN, STORE_INFO_EN, jstSlotLabelEn, jstShortDateEn, trialFeeLineEn, englishConfirmUrl,
  OWNER_NAME_EN, FITSTAGE_TEL_INTL, WHATSAPP_URL,
} from "./trial-confirm-mail";
import { trialConfirmUrl } from "./trial-confirm-token";
import { getTrialConfirmMailSent, getTrialConfirmations, isTrialConfirmed, trialSlotKey } from "./activity-logs";
import { isMailConfigured, sendMail } from "./mailer";
import { jstDateStr } from "./line-notify";
import { createAdminClient } from "./supabase";
import type { TrialLesson } from "./trial-lessons-types";

/**
 * 体験の前日に、お客様へリマインドメールを送る（2026-12-06 尚樹「体験の予約が2日以上前にされた方には、前日にリマインドメールを送るようにしたい」）。
 *
 * いつ：前日の朝9時台（/api/cron/daily-reminders から呼ぶ）。18時の「まだ確認が取れていない人」の LINE より前に届くので、
 *       メールの「予約を確認しました」を押してもらえれば、電話で確かめる人が減る。
 * 送る相手（全部を満たす体験）：
 *   - 状況が「予定」で、明日（日本時間）の体験
 *   - 予約した日（体験を登録した日）が、体験の日の2日以上前（前日・当日に申し込んだ人には送らない）
 *   - お客様のメールアドレスがある
 *   - HPのフォームから自動でできた体験（登録した人が空）は、確定メールを送ってあるものだけ
 *     （フォームの日時はお客様の希望で、まだ決まっていないことがあるため。スタッフが入れた体験は日時が決まっている）
 *   - この日時でまだリマインドを送っていない（activity_logs の trial_reminder_mail で見る。日時を変えたらもう一度送れる）
 * 送信元：確定メールと同じ店舗用のアカウント（info@fitstage.jp。lib/mailer.ts の store）。
 * 止めるとき：Vercel の環境変数 TRIAL_REMINDER_MAIL=off。
 * 料金・キャンセル規定・住所を変えたら、確定メール（trial-confirm-mail.ts）とここを両方直す。
 */
export const TRIAL_REMINDER_MAIL_ENTITY = "trial_reminder_mail";

export function trialReminderMailEnabled(): boolean {
  return (process.env.TRIAL_REMINDER_MAIL ?? "").trim().toLowerCase() !== "off";
}

/** 2つの「YYYY-MM-DD」の日数の差（b − a） */
function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

/** 送る対象かどうか（純粋関数。メールアドレスと送信済みは別に見る） */
export function isReminderTarget(
  t: Pick<TrialLesson, "status" | "scheduledAt" | "createdAt" | "createdById" | "id">,
  opts: { tomorrow: string; confirmMailSent: boolean },
): boolean {
  if (t.status !== "scheduled") return false;
  const day = jstDateStr(t.scheduledAt);
  if (day !== opts.tomorrow) return false;
  if (!t.createdAt || dayDiff(jstDateStr(t.createdAt), day) < 2) return false;
  if (!t.createdById && !opts.confirmMailSent) return false;
  return true;
}

export interface ReminderMailInput {
  customerName: string;
  scheduledAt: string;
  store?: StoreInfo;
  placeText?: string;
  trainerName?: string;
  pair?: boolean;
  onsitePrice?: boolean;
  /** 英語で受ける出張の料金（1名 11,000円・2名 15,000円）か（2026-12-18〜） */
  englishPrice?: boolean;
  onsite?: boolean;
  /** まだ「予約を確認しました」が押されていなければ、そのリンク */
  confirmUrl?: string;
  /** 英語で送るか（顧客に「英語の料金を使い始める日」が入っている＝英語のお客さま。2026-12-20〜） */
  english?: boolean;
}

function tidyName(name: string): string {
  return name.trim().replace(/[\s　]+/g, " ");
}

/** 英語のリマインドメール（確定メールの英語版と同じ言い回し・同じ署名） */
function buildReminderMailEn(i: ReminderMailInput): { subject: string; body: string } {
  const storeEn = i.store ? STORE_INFO_EN[i.store.key] : undefined;
  const placeShort = storeEn?.name ?? i.placeText?.trim() ?? "";
  const subject = `[FIT STAGE] Your trial session tomorrow (${jstShortDateEn(i.scheduledAt)}${placeShort ? `, ${placeShort}` : ""})`;
  const place: string[] = storeEn
    ? [`Studio: FIT STAGE ${storeEn.name}`, `Address: ${storeEn.address}`, `Access: ${storeEn.access}`]
    : i.placeText?.trim() ? [`Place: ${i.placeText.trim()}`] : [];
  const lines: (string | null)[] = [
    `Dear ${tidyName(i.customerName)},`,
    "",
    "This is FIT STAGE, with a reminder about your trial session tomorrow.",
    "",
    "■ Your booking",
    `Date and time: ${jstSlotLabelEn(i.scheduledAt)}`,
    ...place,
    `Session: Trial personal training (60 minutes, ${i.pair ? "2 people" : "1 person"})`,
    "* The 60 minutes include a short consultation (your goals and how your body feels) and the training itself.",
    i.trainerName ? `Your trainer: ${tidyName(i.trainerName)}` : null,
    "",
    ...(i.confirmUrl
      ? [
          "■ Please confirm your booking",
          "If everything looks right, please tap the button below.",
          CONFIRM_BUTTON_LINE_EN,
          i.confirmUrl,
          "* If we haven't heard from you, we may call you to check your booking.",
          "",
        ]
      : []),
    "■ Trial fee",
    trialFeeLineEn(i),
    "You can pay by cash, credit card or PayPay.",
    "",
    "■ What to bring",
    "- Comfortable clothes you can move in.",
    i.onsite ? "- A drink, such as water, ready at hand." : "- A drink, such as water.",
    "",
    "■ Changes and questions",
    "Changes and cancellations are free until 9 p.m. today. After 9 p.m., cancellations and missed appointments count as one session.",
    "Please message us on WhatsApp or call us.",
    "",
    "We look forward to seeing you.",
    "",
    "――――――――――",
    `FIT STAGE${storeEn ? ` ${storeEn.name}` : ""}`,
    `${OWNER_NAME_EN}, Owner`,
    `Tel: ${FITSTAGE_TEL_INTL}`,
    `WhatsApp: ${WHATSAPP_URL}`,
    "Web: https://www.fitstage.jp/en/",
    "――――――――――",
  ];
  return { subject, body: lines.filter((l): l is string => l !== null).join("\n") };
}

/** リマインドメールの文面（確定メールと同じ言い回し・同じ署名にそろえる） */
export function buildReminderMail(i: ReminderMailInput): { subject: string; body: string } {
  if (i.english) return buildReminderMailEn(i);
  const start = new Date(new Date(i.scheduledAt).getTime() + 9 * 3600 * 1000);
  const shortDate = `${start.getUTCMonth() + 1}/${start.getUTCDate()}`;
  const placeShort = i.store?.name ?? i.placeText?.trim() ?? "";
  const subject = `【FIT STAGE】明日の体験レッスンのご案内（${shortDate}${placeShort ? ` ${placeShort}` : ""}）`;

  const place: string[] = i.store
    ? [`店舗：FIT STAGE ${i.store.name}`, `住所：${i.store.address}`, `アクセス：${i.store.access}`]
    : i.placeText?.trim() ? [`場所：${i.placeText.trim()}`] : [];

  const lines: (string | null)[] = [
    `${tidyName(i.customerName)} 様`,
    "",
    "FIT STAGE です。明日の体験レッスンのご案内をお送りします。",
    "",
    "■ ご予約内容",
    `日時：${jstSlotLabel(i.scheduledAt)}`,
    ...place,
    `内容：体験パーソナルトレーニング（60分・${i.pair ? "2名" : "1名"}）`,
    "※60分は、カウンセリング（目標や体の状態の確認）とトレーニングを含めた時間です。",
    i.trainerName ? `担当トレーナー：${tidyName(i.trainerName)}` : null,
    "",
    ...(i.confirmUrl
      ? [
          "■ ご予約の確認のお願い",
          "ご予約内容に問題がなければ、下の「予約を確認しました」ボタンを押してください。",
          CONFIRM_BUTTON_LINE,
          i.confirmUrl,
          "※ボタンが押されていない方には、お電話にてご予約を確認させていただく場合がございます。",
          "",
        ]
      : []),
    "■ 体験料金",
    i.onsitePrice
      ? (i.englishPrice
          // 英語で受ける出張の体験（2026-12-18〜）：1名 11,000円／2名 15,000円
          ? (i.pair ? "15,000円（税込・2名合計）" : "11,000円（税込）")
          : (i.pair ? "13,500円（税込・2名合計）" : "9,900円（税込）"))
      : (i.pair ? "9,900円（税込・2名合計）" : "6,600円（税込）"),
    "お支払いは、現金・クレジットカード・PayPay がご利用いただけます。",
    "",
    "■ 持ち物",
    i.onsite ? "・動きやすい服装でお待ちください。" : "・動きやすい服装でお越しください。",
    i.onsite ? "・お飲み物（お水など）をご用意いただくと安心です。" : "・お飲み物（お水など）をお持ちいただくと安心です。",
    "",
    "■ お時間の変更・お問い合わせ",
    "本日21時までにご連絡いただければ、変更・キャンセルは無料です。21時を過ぎてからのキャンセル・無断キャンセルは1回分の消化となります。",
    "ご連絡は、下記のLINEまたはお電話にてお願いいたします。",
    "",
    "当日お会いできることを楽しみにしております。",
    "",
    "――――――――――",
    `FIT STAGE${i.store ? ` ${i.store.name}` : ""}`,
    `代表：${OWNER_NAME}`,
    `TEL：${FITSTAGE_TEL}`,
    `LINE：${i.onsite && !i.store ? ONSITE_LINE_URL : STORE_LINE_URL}`,
    `Web：${i.store?.url ?? "https://www.fitstage.jp/"}`,
    "――――――――――",
  ];
  return { subject, body: lines.filter((l): l is string => l !== null).join("\n") };
}

/** この日時でリマインドを送ったか（体験 id → 送ったときの日時の鍵） */
async function getReminderSent(ids: string[]): Promise<Record<string, Set<string>>> {
  if (ids.length === 0) return {};
  const { data, error } = await createAdminClient()
    .from("activity_logs")
    .select("entity_id, summary")
    .eq("entity_type", TRIAL_REMINDER_MAIL_ENTITY)
    .in("entity_id", ids);
  if (error || !data) throw new Error("送信済みの記録が読めませんでした");
  const out: Record<string, Set<string>> = {};
  for (const r of data as { entity_id: string | null; summary: string | null }[]) {
    if (!r.entity_id) continue;
    const slot = r.summary?.match(/（([^（）]+)）$/)?.[1] ?? "";
    (out[r.entity_id] ??= new Set()).add(slot);
  }
  return out;
}

export async function sendTrialReminderMails(now: Date = new Date()): Promise<{ sent: number; skipped: string[] }> {
  if (!trialReminderMailEnabled()) return { sent: 0, skipped: ["disabled"] };
  if (!isMailConfigured("store")) return { sent: 0, skipped: ["mail-not-configured"] };

  const today = jstDateStr(now);
  const tomorrow = jstDateStr(now.getTime() + 24 * 3600 * 1000);
  const [trials, mailSent, confirmations] = await Promise.all([
    getTrialLessons(today), getTrialConfirmMailSent(), getTrialConfirmations(),
  ]);
  const targets = trials.filter((t) => isReminderTarget(t, { tomorrow, confirmMailSent: !!mailSent[t.id] }));
  if (targets.length === 0) return { sent: 0, skipped: [] };

  // 送信済みの記録が読めないときは、二重に送らないよう何もしない
  const already = await getReminderSent(targets.map((t) => t.id));
  const stores = await getStores().catch(() => []);
  const skipped: string[] = [];
  let sent = 0;

  for (const t of targets) {
    const slot = trialSlotKey(t.scheduledAt);
    if (already[t.id]?.has(slot)) continue;
    const customer = await getCustomer(t.customerId).catch(() => null);
    const to = customer?.email?.trim() ?? "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { skipped.push(`${t.id}:no-email`); continue; }

    const items = parseTrialNote(t.note).items;
    const get = (l: string) => items.find((x) => x.label === l)?.value;
    const store = storeForTrial(t.deliveryMode, stores.find((s) => s.id === t.storeId)?.name, get("希望店舗"), t.location);
    const confirmed = isTrialConfirmed(confirmations[t.id], t.scheduledAt);
    const baseConfirmUrl = confirmed ? undefined : trialConfirmUrl(t.id, t.scheduledAt) ?? undefined;
    // 英語のお客さま（顧客に「英語の料金を使い始める日」が入っている）には英語で送る（2026-12-20〜）
    const english = !!customer?.englishPriceFrom;
    const confirmUrl = english ? englishConfirmUrl(baseConfirmUrl) : baseConfirmUrl;
    const mail = buildReminderMail({
      customerName: t.customerName,
      scheduledAt: t.scheduledAt,
      store,
      placeText: store ? undefined : t.location,
      trainerName: t.trainerMemberName,
      pair: isPair(get("利用人数")) || !!t.pairCustomerId,
      onsitePrice: isOnsiteTrialPrice(t),
      englishPrice: isOnsiteTrialPrice(t) && isEnglishPriceOn(customer, t.scheduledAt),
      onsite: t.deliveryMode === "onsite",
      confirmUrl,
      english,
    });
    const html = baseConfirmUrl ? confirmMailHtml(mail.body, baseConfirmUrl) : undefined;
    const res = await sendMail({ to, subject: mail.subject, text: mail.body, html, account: "store" });
    if (!res.ok) { skipped.push(`${t.id}:send-failed`); continue; }
    sent++;
    try {
      await createAdminClient().from("activity_logs").insert({
        action: "create", entity_type: TRIAL_REMINDER_MAIL_ENTITY, entity_id: t.id,
        summary: `体験の前日リマインドを送信: ${t.customerName} 様（${slot}）`,
      });
    } catch (e) {
      console.error("[trial-reminder-mail] 送信の記録に失敗", e);
    }
  }
  return { sent, skipped };
}

/**
 * お客様が書いたもの（体験予約フォーム・確認事項への同意・入会申込書）を、1つの形にそろえる（2026-12-09 尚樹「わかりやすくまとめたい」）。
 *
 * 今までは「体験の備考」「同意の記録」「入会申し込み」の3か所にバラバラに入っていた。
 * - 「お客様の記入」（/intake）… 届いた順に全部
 * - 顧客のページ（/master/customers/[id]）… その人の分だけ
 * の2つの画面が、ここで作った同じ形（IntakeEntry）を出す。純粋な関数だけ（DBは読まない）。
 *
 * 体験予約フォーム・入会フォームは、送るときに確認事項への同意も一緒に届く（同意の記録が1件できる）。
 * それを別の行で出すと同じ送信が2行に見えるので、体験予約・入会の行の中に「確認事項：同意済み」として入れ、
 * 同意の行として出すのは、同意ボタンで届いたものと、どれにも当てはまらなかったものだけにする。
 */

import type { TrialLesson } from "./trial-lessons-types";
import type { ConsentRecord } from "./consent-records-types";
import type { MembershipApplication } from "./membership-applications-types";
import { hasHealthFlag } from "./membership-applications-types";
import { looksLikeApplication, parseTrialNote } from "./trial-note";
import type { Lang } from "./i18n";

export type IntakeKind = "trial" | "consent" | "application";

export type IntakeItem = { label: string; value: string };

export type IntakeEntry = {
  kind: IntakeKind;
  /** 種類ごとの id（体験・同意の記録・入会申込書） */
  id: string;
  /** 届いた日時 */
  at: string;
  customerId?: string;
  name: string;
  /** 一覧の1行目の右に出すひとこと */
  summary: string;
  /** 開いたときに出す中身 */
  items: IntakeItem[];
  /** 持病・ケガなどの申告がある */
  health: boolean;
  /** まだやることがあるときの札（「体験がまだ」「未対応」） */
  todo?: string;
  /** 一緒に届いた確認事項への同意（体験予約・入会のとき） */
  consentAt?: string;
};

const L = (lang: Lang, ja: string, en: string) => (lang === "en" ? en : ja);

function jst(iso: string, lang: Lang): string {
  return new Date(iso).toLocaleString(lang === "en" ? "en-US" : "ja-JP", {
    timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit",
  });
}

function push(items: IntakeItem[], label: string, value?: string | null) {
  const v = (value ?? "").toString().trim();
  if (v) items.push({ label, value: v });
}

/** 申告の答えが「あり」か（なし・None・空は「なし」） */
function healthYes(v?: string): boolean {
  const s = (v ?? "").trim();
  if (!s) return false;
  return !/^(なし|無し|ない|いいえ|no|none|n\/a|特になし)/i.test(s);
}

/** HPのフォームから自動でできた体験か（登録した人が空で、備考に申込内容が入っている） */
export function isFormTrial(t: TrialLesson): boolean {
  return !t.createdById && looksLikeApplication(t.note);
}

const isButtonConsent = (c: ConsentRecord) => c.form.includes("同意ボタン");

export function buildIntakeEntries(
  input: { trials: TrialLesson[]; consents: ConsentRecord[]; applications: MembershipApplication[] },
  lang: Lang,
): IntakeEntry[] {
  const out: IntakeEntry[] = [];
  const usedConsent = new Set<string>();

  // ── 入会申込書（同意は applicationId でつながる） ──
  for (const a of input.applications) {
    const c = input.consents.find((x) => x.applicationId === a.id);
    if (c) usedConsent.add(c.id);
    const items: IntakeItem[] = [];
    push(items, L(lang, "プラン", "Plan"), a.plan);
    push(items, L(lang, "希望店舗・フォーム", "Store / form"), a.storeName);
    push(items, L(lang, "フリガナ", "Kana"), a.fullNameKana);
    push(items, L(lang, "生年月日", "Date of birth"), a.dateOfBirth);
    push(items, L(lang, "電話", "Phone"), a.phoneNumber);
    push(items, L(lang, "メール", "Email"), a.email);
    push(items, L(lang, "住所", "Address"), [a.postalCode ? `〒${a.postalCode}` : "", a.address ?? ""].filter(Boolean).join(" "));
    push(items, L(lang, "緊急連絡先", "Emergency contact"),
      [a.emergencyName, a.emergencyRelation ? `（${a.emergencyRelation}）` : "", a.emergencyPhone].filter(Boolean).join(" "));
    push(items, L(lang, "お支払い方法", "Payment"), a.paymentMethod);
    push(items, L(lang, "持病", "Medical condition"), a.healthCondition);
    push(items, L(lang, "服薬", "Medication"), a.healthMedicine);
    push(items, L(lang, "ケガ", "Injury"), a.healthInjury);
    if (a.healthMaternity) push(items, L(lang, "妊娠・産後", "Pregnancy / postpartum"), L(lang, "あり", "Yes"));
    push(items, L(lang, "健康について（記入）", "Health notes"), a.healthNote);
    push(items, L(lang, "保護者", "Guardian"),
      a.guardianName ? `${a.guardianName}${a.guardianRelation ? `（${a.guardianRelation}）` : ""}${a.guardianConsent ? L(lang, "・同意あり", " · consented") : ""}` : "");
    push(items, L(lang, "写真の掲載", "Photos"), a.photoConsent);
    push(items, L(lang, "ご要望", "Requests"), a.requestNote);
    push(items, L(lang, "会員規約", "Terms"), a.agreedToTerms ? L(lang, "同意済み", "Agreed") : L(lang, "未同意", "Not agreed"));
    push(items, L(lang, "署名", "Signature"), a.signatureName);
    if (c) push(items, L(lang, "確認事項", "Health & privacy notice"), L(lang, `同意済み（版 ${c.consentVersion ?? "—"}）`, `Agreed (version ${c.consentVersion ?? "—"})`));
    push(items, L(lang, "対応メモ", "Staff note"), a.note);
    out.push({
      kind: "application", id: a.id, at: a.createdAt, customerId: a.customerId, name: a.fullName,
      summary: [a.plan, a.storeName].filter(Boolean).join("・"),
      items, health: hasHealthFlag(a),
      todo: a.status === "new" ? L(lang, "未対応", "To do") : undefined,
      consentAt: c?.agreedAt,
    });
  }

  // ── 体験予約フォーム（同意は 同じ顧客・30分以内に届いたもの） ──
  for (const t of input.trials) {
    if (!isFormTrial(t)) continue;
    const created = Date.parse(t.createdAt);
    const c = input.consents.find((x) => !usedConsent.has(x.id) && !isButtonConsent(x)
      && x.customerId === t.customerId && Math.abs(Date.parse(x.agreedAt) - created) < 30 * 60000);
    if (c) usedConsent.add(c.id);
    const parsed = parseTrialNote(t.note);
    const items: IntakeItem[] = [];
    push(items, L(lang, "体験の日時", "Trial date"), jst(t.scheduledAt, lang));
    push(items, L(lang, "場所", "Place"), t.location);
    push(items, L(lang, "担当", "Trainer"), t.trainerMemberName);
    for (const it of parsed.items) push(items, it.label, it.value);
    push(items, L(lang, "メモ", "Memo"), parsed.freeText);
    if (c) push(items, L(lang, "確認事項", "Health & privacy notice"), L(lang, `同意済み（版 ${c.consentVersion ?? "—"}）`, `Agreed (version ${c.consentVersion ?? "—"})`));
    const healthLine = parsed.items.find((x) => x.label.includes("持病") || x.label.includes("健康"));
    out.push({
      kind: "trial", id: t.id, at: t.createdAt, customerId: t.customerId, name: t.customerName,
      summary: [jst(t.scheduledAt, lang), t.location].filter(Boolean).join("・"),
      items, health: healthYes(healthLine?.value) || healthYes(c?.healthAnswer),
      todo: t.status === "cancelled" ? L(lang, "キャンセル", "Cancelled") : undefined,
      consentAt: c?.agreedAt,
    });
  }

  // ── 同意（同意ボタン・どれにも当てはまらなかったもの） ──
  for (const c of input.consents) {
    if (usedConsent.has(c.id)) continue;
    const items: IntakeItem[] = [];
    push(items, L(lang, "フォーム", "Form"), c.form);
    push(items, L(lang, "電話", "Phone"), c.phoneNumber);
    push(items, L(lang, "メール", "Email"), c.email);
    push(items, L(lang, "生年月日", "Date of birth"), c.dateOfBirth);
    // カウンセリングシート（2026-12-24〜）の中身。「見出し: 中身」をそのまま項目にする
    for (const it of parseTrialNote(c.counseling).items) push(items, it.label, it.value);
    push(items, L(lang, "持病・ケガなどの申告", "Health declared"), [c.healthAnswer, c.healthDetail].filter(Boolean).join("：") || L(lang, "（記入なし）", "(none)"));
    push(items, L(lang, "言語", "Language"), c.language === "en" ? "English" : c.language === "ja" ? "日本語" : c.language);
    push(items, L(lang, "確認事項の版", "Notice version"), c.consentVersion);
    out.push({
      kind: "consent", id: c.id, at: c.agreedAt, customerId: c.customerId, name: c.fullName,
      summary: c.counseling ? (parseTrialNote(c.counseling).items.find((i) => i.label === "お悩み・目的")?.value ?? c.form) : c.form,
      items, health: c.healthAnswer === "あり" || healthYes(c.healthDetail),
      todo: isButtonConsent(c) && !c.customerId ? L(lang, "体験がまだ", "No trial yet") : undefined,
      consentAt: c.agreedAt,
    });
  }

  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export const INTAKE_KIND_LABEL: Record<IntakeKind, { ja: string; en: string; cls: string }> = {
  trial:       { ja: "体験予約", en: "Trial booking", cls: "bg-purple-100 text-purple-700" },
  consent:     { ja: "同意",     en: "Consent",       cls: "bg-emerald-100 text-emerald-700" },
  application: { ja: "入会申込", en: "Application",   cls: "bg-gold-50 text-gold-600 border border-gold-200" },
};

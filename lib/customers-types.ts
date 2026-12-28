// CustomerPlan is kept here because trial-lessons uses it for contractPlan
export type CustomerPlan = "monthly" | "pay_as_you_go";
/**
 * lost＝体験のみ（入会せず）。2026-12-09 尚樹「体験不成約のときのために」。
 * 体験の契約結果を「不成立」にすると自動でこれになる（lessons/trial/actions.ts）。退会と同じく、選ぶ一覧には検索したときだけ出す。
 */
export type CustomerStatus = "active" | "inactive" | "pending" | "trial" | "lost";

/** 通っていない人（退会・体験のみ）。選ぶ一覧では検索したときだけ出す */
export function isGoneStatus(s: string | undefined | null): boolean {
  return s === "inactive" || s === "lost";
}
export type CustomerType = "individual" | "corporate";
/** 支払期限を、対象月の当月・翌月・翌々月のどれで見るか */
export type PaymentDueMonth = "same" | "next" | "next2";
/** 対象月から何か月後か */
export const PAYMENT_DUE_MONTH_OFFSET: Record<PaymentDueMonth, number> = { same: 0, next: 1, next2: 2 };
/** DBや画面から来た文字列を PaymentDueMonth にそろえる（知らない値は翌月） */
export function toPaymentDueMonth(v: unknown): PaymentDueMonth {
  return v === "same" || v === "next2" ? v : "next";
}
/**
 * そのお客さまをどこから受けているか。
 * - own: 自社のお客さま（これまでどおり。担当営業が付く）
 * - fct: FCT（ファーストクラストレーナーズ）経由のお客さま
 */
export type SalesChannel = "own" | "fct";

export interface Customer {
  id: string;
  /** 任意。スポットのお客さまなど、聞いていないこともある */
  email?: string;
  fullName: string;
  dateOfBirth?: string;
  address?: string;
  phoneNumber?: string;
  desiredStartDate?: string;
  singleSessionPrice?: number;  // 都度プランの単価（顧客ごと・管理者入力）
  /** 英語の出張の料金（1名60分 11,000円）を使い始める日（YYYY-MM-DD・日本時間）。空なら日本語の料金（2026-12-18〜） */
  englishPriceFrom?: string;
  salesMemberId?: string;       // 担当営業（members.id）。FCT経由の場合は付かない
  salesChannel?: SalesChannel;  // 自社 / FCT経由（未設定は自社あつかい）
  billingName?: string;         // 請求書の宛名（上書き。未設定なら fullName）
  billingToCustomerId?: string; // 請求のまとめ先（この顧客分を別顧客に請求する）
  /**
   * 段階単価。「まとめた人数の合計で 4回目まで9,200円／5回目から9,000円」のような契約。
   * 請求まとめ先（法人など）に設定する。まとめられる側に入れても使われない。
   * 形は [{ fromCount, unitPrice }]（lib/session-tiers.ts）
   */
  sessionTiers?: { fromCount: number; unitPrice: number }[];
  billingCutoffDay?: number;        // 請求の締日。未設定なら月末締め（暦の月）
  invoiceSendDay?: number;          // 請求書を送る日（毎月）。未設定なら決まりなし
  paymentDueMonth: PaymentDueMonth; // 支払期限が当月・翌月・翌々月か
  paymentDueDay?: number;           // 支払期限の日。未設定は末日
  /** 請求書の明細を税抜で出す（法人向け。合計欄で税抜・消費税・税込を分けて出す） */
  invoiceTaxExcluded: boolean;
  /** 請求書を送るメールの宛名（ご担当者名）。未設定なら「ご担当者様」 */
  billingContactName?: string;
  /** レッスンの基本の長さ（分）。空なら60分。レッスン登録の終了時刻の初期値に使う（2026-12-07 大阪西電設＝90分） */
  lessonMinutes?: number;
  agreedToTerms: boolean;
  status: CustomerStatus;
  customerType: CustomerType;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export const STATUS_LABEL: Record<CustomerStatus, string> = {
  trial:    "体験申し込み",
  active:   "在籍中",
  inactive: "退会",
  pending:  "審査中",
  lost:     "体験のみ（入会せず）",
};

export const CUSTOMER_TYPE_LABEL: Record<CustomerType, string> = {
  individual: "個人",
  corporate:  "法人",
};

/** 担当営業のプルダウンで FCT を選んだときの値。members.id と混ざらない固定文字列 */
export const FCT_SALES_VALUE = "fct";
export const FCT_SALES_LABEL = "FCT（ファーストクラストレーナーズ）";

/**
 * FCT経由のお客さまか。
 *
 * これ1つで次の3つが決まる（設定をあちこちに増やさないための判定）。
 *   ① FCT店舗の利用料は0円（FCTが場所を用意してくれる）
 *   ② お客さまへの請求書は作らない（FCTから1レッスンあたり一定額が入る）
 *   ③ 自社の営業歩合・成約ボーナスは発生しない
 */
export function isFctCustomer(c?: Pick<Customer, "salesChannel"> | null): boolean {
  return c?.salesChannel === "fct";
}

export const PAYMENT_DUE_MONTH_LABEL: Record<PaymentDueMonth, string> = {
  same: "当月",
  next: "翌月",
  next2: "翌々月",
};

/**
 * 請求書の送付日（customers.invoice_send_day）。
 * 1〜31 = 毎月その日（月に無い日は末日）。-1〜-7 = 月末のN日前（-3 なら 31日の月は28日、2月は25日）。
 * 「末締め・当月末払い」の請求先は、月末より前に送るので、日にちを月末から数える（2026-12-28 尚樹）。
 */
export const INVOICE_SEND_BEFORE_END = [1, 2, 3, 5, 7] as const;
export function isValidInvoiceSendDay(n: number): boolean {
  return Number.isInteger(n) && ((n >= 1 && n <= 31) || (n <= -1 && n >= -7));
}
/** その月で、実際に送る日（1〜末日） */
export function invoiceSendDayOfMonth(sendDay: number, lastDay: number): number {
  return sendDay < 0 ? Math.max(1, lastDay + sendDay) : Math.min(sendDay, lastDay);
}

/** 「翌月末」「当月25日」のような表示用ラベル */
export function paymentDueRuleLabel(month: PaymentDueMonth, day?: number): string {
  return `${PAYMENT_DUE_MONTH_LABEL[month]}${day == null ? "末日" : `${day}日`}`;
}

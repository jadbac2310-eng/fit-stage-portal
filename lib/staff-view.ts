/**
 * 管理者でない人（トレーナー）の画面に渡すデータから、見せなくてよいお金の情報を抜く（2026-12-23 尚樹
 * 「他のトレーナーが見てもしゃあない表示が多すぎる」→ 微妙なものは尚樹の答えで決めた）。
 * - 会場（店舗・レンタルジム・FCT・アヴニール）：名前・住所は見せる。1回の利用料と FCT の歩合の % は見せない
 * - お客さま：標準の料金表（プランマスタ・体験の標準の金額）は見せる。お客さまごとの金額・回数券の金額・請求の決まりは見せない
 * - 時給の仕事：自分の分だけ時給を残す
 * 画面に出していなくても、ページの中（ブラウザに届くデータ）に入っていれば見られるので、サーバーで抜く。
 * 抜いた値は保存のときに使われない（サーバーが前の値かマスタの値を使う。lib/venue-fee-guard.ts・各 actions）。
 */

type WithFee = { fee?: number | null };

/** 会場のマスタから利用料（と FCT の歩合）を抜く。型の都合で 0 を入れる（画面では管理者にしか出さない） */
export function venuesForStaff<T extends WithFee & { rate?: number | null }>(venues: T[]): T[] {
  return venues.map((v) => ({ ...v, fee: 0, ...("rate" in v ? { rate: 0 } : {}) }));
}

/** お客さまから、お客さまごとの金額・請求の決まりを抜く */
export function customersForStaff<T extends {
  singleSessionPrice?: number; sessionTiers?: unknown; billingName?: string; billingToCustomerId?: string;
  billingCutoffDay?: number; invoiceSendDay?: number; paymentDueDay?: number; billingContactName?: string;
}>(customers: T[]): T[] {
  return customers.map((c) => ({
    ...c,
    singleSessionPrice: undefined, sessionTiers: undefined, billingName: undefined, billingToCustomerId: undefined,
    billingCutoffDay: undefined, invoiceSendDay: undefined, paymentDueDay: undefined, billingContactName: undefined,
  }));
}

/** レッスン・体験から、この回の金額と場所代を抜く */
export function lessonsForStaff<T extends {
  amount?: number; rentalGymFee?: number; storeFee?: number; fctStoreFee?: number; avenirStoreFee?: number;
}>(lessons: T[]): T[] {
  return lessons.map((l) => ({
    ...l, amount: undefined, rentalGymFee: undefined, storeFee: undefined, fctStoreFee: undefined, avenirStoreFee: undefined,
  }));
}

/** 回数券から金額を抜く */
export function passesForStaff<T extends { price?: number }>(passes: T[]): T[] {
  return passes.map((p) => ({ ...p, price: undefined }));
}

/** 時給の仕事：自分の分だけ時給を残す */
export function hourlyTasksForStaff<T extends { memberId?: string; hourlyRate: number }>(tasks: T[], viewerId: string): T[] {
  return tasks.map((t) => (t.memberId === viewerId ? t : { ...t, hourlyRate: 0 }));
}

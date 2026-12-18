import { cache } from "react";
import { createAdminClient, fetchAllRows } from "./supabase";
import { normalizeTiers } from "./session-tiers-types";
export type { CustomerPlan, CustomerStatus, CustomerType, SalesChannel, Customer } from "./customers-types";
export { STATUS_LABEL, CUSTOMER_TYPE_LABEL, isFctCustomer } from "./customers-types";
import { toPaymentDueMonth } from "./customers-types";
import type { Customer, CustomerStatus, CustomerType, PaymentDueMonth, SalesChannel } from "./customers-types";

type DbRow = {
  id: string;
  email: string | null;
  full_name: string;
  date_of_birth: string;
  address: string | null;
  phone_number: string | null;
  desired_start_date: string | null;
  single_session_price: number | null;
  english_price_from?: string | null;
  sales_member_id: string | null;
  sales_channel?: string | null;
  billing_name: string | null;
  billing_to_customer_id: string | null;
  session_tiers?: unknown;
  billing_cutoff_day?: number | null;
  invoice_send_day?: number | null;
  payment_due_month?: string | null;
  payment_due_day?: number | null;
  invoice_tax_excluded?: boolean | null;
  billing_contact_name?: string | null;
  lesson_minutes?: number | null;
  agreed_to_terms: boolean;
  electronic_signature: string | null;
  status: CustomerStatus;
  customer_type: CustomerType;
  note: string | null;
  created_at: string;
  updated_at: string;
};

function fromDb(row: DbRow): Customer {
  return {
    id:               row.id,
    email:            row.email ?? undefined,
    fullName:         row.full_name,
    dateOfBirth:      row.date_of_birth,
    address:          row.address          ?? undefined,
    phoneNumber:      row.phone_number      ?? undefined,
    desiredStartDate: row.desired_start_date ?? undefined,
    singleSessionPrice: row.single_session_price ?? undefined,
    englishPriceFrom: row.english_price_from ?? undefined,
    salesMemberId:    row.sales_member_id ?? undefined,
    salesChannel:     row.sales_channel === "fct" ? "fct" : "own",
    billingName:      row.billing_name ?? undefined,
    billingToCustomerId: row.billing_to_customer_id ?? undefined,
    sessionTiers:     normalizeTiers(row.session_tiers),
    billingCutoffDay: row.billing_cutoff_day ?? undefined,
    invoiceSendDay:   row.invoice_send_day ?? undefined,
    paymentDueMonth:  toPaymentDueMonth(row.payment_due_month),
    paymentDueDay:    row.payment_due_day ?? undefined,
    invoiceTaxExcluded: row.invoice_tax_excluded === true,
    billingContactName: row.billing_contact_name ?? undefined,
    lessonMinutes:    row.lesson_minutes ?? undefined,
    agreedToTerms:    row.agreed_to_terms,
    status:           row.status,
    customerType:     row.customer_type ?? "individual",
    note:             row.note ?? undefined,
    createdAt:        row.created_at,
    updatedAt:        row.updated_at,
  };
}

async function getCustomersUncached(): Promise<Customer[]> {
  const client = createAdminClient();
  const { data, error } = await fetchAllRows((from, to) => client
    .from("customers")
    .select("*")
    .order("created_at", { ascending: false })
    .order("id", { ascending: true })
    .range(from, to));
  if (error) throw error;
  // 名前順（あいうえお順）で返す。人数が増えると登録順では目当ての人を探せないため、
  // プルダウンも一覧もここで揃える（登録順で見たい画面は createdAt で並べ直す）。
  return (data as DbRow[]).map(fromDb)
    .sort((a, b) => a.fullName.localeCompare(b.fullName, "ja"));
}

export async function getCustomer(id: string): Promise<Customer | null> {
  const { data, error } = await createAdminClient()
    .from("customers")
    .select("*")
    .eq("id", id)
    .single();
  if (error || !data) return null;
  return fromDb(data as DbRow);
}

export async function addCustomer(
  // 支払期限ルールは省略可。省略時はDBの既定（翌月末）になる。
  // 請求まわりは画面で「未設定」を選べるので、undefined だけでなく null も受ける
  input: Omit<Customer, "id" | "createdAt" | "updatedAt"
    | "paymentDueMonth" | "paymentDueDay" | "invoiceSendDay" | "billingCutoffDay"
    | "billingName" | "billingToCustomerId" | "sessionTiers" | "invoiceTaxExcluded" | "billingContactName">
    & Partial<{
      invoiceTaxExcluded:  boolean;
      billingContactName:  string | null;
      paymentDueMonth:     PaymentDueMonth;
      paymentDueDay:       number | null;
      invoiceSendDay:      number | null;
      billingCutoffDay:    number | null;
      billingName:         string | null;
      billingToCustomerId: string | null;
      sessionTiers:        { fromCount: number; unitPrice: number }[] | null;
    }>
): Promise<Customer> {
  const client = createAdminClient();
  const row = {
      ...(input.billingCutoffDay !== undefined && { billing_cutoff_day: input.billingCutoffDay }),
      ...(input.invoiceSendDay  !== undefined && { invoice_send_day:  input.invoiceSendDay }),
      ...(input.paymentDueMonth !== undefined && { payment_due_month: input.paymentDueMonth }),
      ...(input.paymentDueDay   !== undefined && { payment_due_day:   input.paymentDueDay }),
      ...(input.invoiceTaxExcluded !== undefined && { invoice_tax_excluded: input.invoiceTaxExcluded }),
      ...(input.billingContactName !== undefined && { billing_contact_name: input.billingContactName }),
      ...(input.lessonMinutes != null && { lesson_minutes: input.lessonMinutes }),
      email:              input.email       ?? null,
      full_name:          input.fullName,
      date_of_birth:      input.dateOfBirth  ?? null,
      address:            input.address            ?? null,
      phone_number:       input.phoneNumber         ?? null,
      desired_start_date: input.desiredStartDate    ?? null,
      single_session_price: input.singleSessionPrice ?? null,
      ...(input.englishPriceFrom !== undefined && { english_price_from: input.englishPriceFrom }),
      sales_member_id:    input.salesMemberId       ?? null,
      sales_channel:      input.salesChannel        ?? "own",
      // 新規登録の画面でも請求まとめ先・請求宛名を選べるので、ここで必ず保存する。
      // 以前はこの2行が無く、登録時に選んだまとめ先が黙って消えていた
      billing_to_customer_id: input.billingToCustomerId ?? null,
      billing_name:       input.billingName         ?? null,
      session_tiers:      input.sessionTiers        ?? null,
      agreed_to_terms:    input.agreedToTerms,
      status:             input.status,
      customer_type:      input.customerType        ?? "individual",
      note:               input.note ?? null,
  };

  let { data, error } = await client.from("customers").insert(row).select().single();
  // sales_channel が未適用の環境では、その列を外して再試行（顧客登録自体は止めない）
  if (error && isMissingSalesChannel(error)) {
    const { sales_channel, ...rest } = row;
    void sales_channel;
    ({ data, error } = await client.from("customers").insert(rest).select().single());
  }
  if (error) throw error;
  return fromDb(data as DbRow);
}

export const MISSING_BILLING_MESSAGE =
  "請求まとめ先・請求宛名を保存できませんでした。ほかの項目も保存されていません。開発担当に連絡してください。";

/** sales_channel 列がまだ無い環境か（マイグレーション未適用） */
function isMissingSalesChannel(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  return /sales_channel/i.test(error.message ?? "") &&
         (error.code === "42703" || error.code === "PGRST204" || /column/i.test(error.message ?? ""));
}

export async function updateCustomer(
  id: string,
  input: Partial<{
    email: string | null;
    fullName: string;
    dateOfBirth: string | null;
    address: string | null;
    phoneNumber: string | null;
    desiredStartDate: string | null;
    singleSessionPrice: number | null;
    englishPriceFrom: string | null;
    salesMemberId: string | null;
    salesChannel: SalesChannel;
    billingName: string | null;
    billingToCustomerId: string | null;
    sessionTiers: { fromCount: number; unitPrice: number }[] | null;
    billingCutoffDay: number | null;
    invoiceSendDay: number | null;
    paymentDueMonth: PaymentDueMonth;
    paymentDueDay: number | null;
    invoiceTaxExcluded: boolean;
    billingContactName: string | null;
    lessonMinutes: number | null;
    agreedToTerms: boolean;
    status: CustomerStatus;
    customerType: CustomerType;
    note: string | null;
  }>
): Promise<Customer | null> {
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.email            !== undefined) patch.email              = input.email;
  if (input.fullName         !== undefined) patch.full_name          = input.fullName;
  if (input.dateOfBirth      !== undefined) patch.date_of_birth      = input.dateOfBirth;
  if (input.address          !== undefined) patch.address            = input.address;
  if (input.phoneNumber      !== undefined) patch.phone_number       = input.phoneNumber;
  if (input.desiredStartDate !== undefined) patch.desired_start_date = input.desiredStartDate;
  if (input.singleSessionPrice !== undefined) patch.single_session_price = input.singleSessionPrice ?? null;
  if (input.englishPriceFrom !== undefined) patch.english_price_from = input.englishPriceFrom ?? null;
  if (input.salesMemberId    !== undefined) patch.sales_member_id    = input.salesMemberId ?? null;
  if (input.salesChannel     !== undefined) patch.sales_channel       = input.salesChannel;
  if (input.billingName      !== undefined) patch.billing_name       = input.billingName ?? null;
  if (input.billingToCustomerId !== undefined) patch.billing_to_customer_id = input.billingToCustomerId ?? null;
  if (input.sessionTiers        !== undefined) patch.session_tiers = input.sessionTiers ?? null;
  if (input.billingCutoffDay !== undefined) patch.billing_cutoff_day = input.billingCutoffDay ?? null;
  if (input.invoiceSendDay   !== undefined) patch.invoice_send_day  = input.invoiceSendDay ?? null;
  if (input.paymentDueMonth  !== undefined) patch.payment_due_month = input.paymentDueMonth;
  if (input.paymentDueDay    !== undefined) patch.payment_due_day   = input.paymentDueDay ?? null;
  if (input.invoiceTaxExcluded !== undefined) patch.invoice_tax_excluded = input.invoiceTaxExcluded;
  if (input.billingContactName !== undefined) patch.billing_contact_name = input.billingContactName ?? null;
  if (input.lessonMinutes    !== undefined) patch.lesson_minutes    = input.lessonMinutes ?? null;
  if (input.agreedToTerms    !== undefined) patch.agreed_to_terms    = input.agreedToTerms;
  if (input.status           !== undefined) patch.status             = input.status;
  if (input.customerType     !== undefined) patch.customer_type      = input.customerType;
  if (input.note             !== undefined) patch.note               = input.note ?? null;

  const client = createAdminClient();
  let { data, error } = await client.from("customers").update(patch).eq("id", id).select().single();
  // sales_channel が未適用の環境では、その列を外して再試行
  // lesson_minutes（レッスンの基本の長さ）が未適用の環境では、その列だけ外して保存する
  if (error && /lesson_minutes/i.test(error.message ?? "")) {
    const { lesson_minutes, ...rest } = patch;
    void lesson_minutes;
    ({ data, error } = await client.from("customers").update(rest).eq("id", id).select().single());
  }
  if (error && isMissingSalesChannel(error)) {
    const { sales_channel, ...rest } = patch;
    void sales_channel;
    ({ data, error } = await client.from("customers").update(rest).eq("id", id).select().single());
  }
  // 請求まとめ先・請求宛名は、画面で選んだ値そのもの。
  // ここで黙って外して保存すると「保存できたのに、まとめ先が入っていない」状態になり、
  // 請求書が別々に出ているのに誰も原因に気づけない。失敗は失敗として見せる。
  if (error && /billing_(name|to_customer_id)/i.test(error.message ?? "")) {
    throw new Error(MISSING_BILLING_MESSAGE);
  }
  // 支払期限ルール（payment_due_*）が未適用の環境でも同じく外して再試行
  if (error && /payment_due_(month|day)|invoice_send_day|billing_cutoff_day/i.test(error.message ?? "")) {
    const { payment_due_month, payment_due_day, invoice_send_day, billing_cutoff_day, ...rest } = patch;
    void payment_due_month; void payment_due_day; void invoice_send_day; void billing_cutoff_day;
    ({ data, error } = await client.from("customers").update(rest).eq("id", id).select().single());
  }
  if (error) throw error;
  return fromDb(data as DbRow);
}

export async function deleteCustomer(id: string): Promise<void> {
  const { error } = await createAdminClient()
    .from("customers")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

export async function getCustomersCount(): Promise<number> {
  const { count, error } = await createAdminClient()
    .from("customers")
    .select("*", { count: "exact", head: true });
  if (error) throw error;
  return count ?? 0;
}

/**
 * 同じリクエストの中では1回だけ読む（React の cache）。
 *
 * 1ページ表示するのに、レイアウト・ページ・サーバーアクションが
 * それぞれ同じ表を取りに行っていた。中身は同じなので、最初の1回を使い回す。
 * 次のリクエストでは必ず読み直すので、画面が古くなることはない。
 */
export const getCustomers = cache(getCustomersUncached);

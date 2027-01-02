import { cache } from "react";
import { createAdminClient, createAuthClient } from "./supabase";
import { ActionError } from "./action-result";
import { DEFAULT_COMMISSION_PAY_DAY, normalizePayDay } from "./commission-pay-date";
import { canReception } from "./pipeline-access";
import { portalStateOf } from "./portal-gate";

export interface Member {
  id: string;
  name: string;
  email?: string;
  role?: string;
  note?: string;
  avatarUrl?: string;
  authUserId?: string;
  isAdmin: boolean;
  /** 運営者本人。歩合の対象外にし、売上はまるごと利益に残す（利益＝オーナーの取り分） */
  isOwner: boolean;
  /** レッスン開始前のLINEリマインドを受け取るか（既定true） */
  lessonReminder: boolean;
  /** LINE通知そのものを受け取るか（既定true）。off にするとどの通知も送らない */
  lineNotify: boolean;
  commissionRate?: number; // トレーナー歩合率（％）。未設定は既定50%
  /** コミッションの支払日。月末じめ翌月のこの日に振り込む（杉元さんは15日、ほかは25日） */
  commissionPayDay?: number;
  invoiceNumber?: string;  // インボイス登録番号（コミッション明細に表示）
  /** 生年月日（YYYY-MM-DD）。星まわり（運気）を出すのに使う。本人か管理者が入れる */
  birthDate?: string;
  /** 話せる言語（「日本語・English」のように「・」区切り） */
  languages?: string;
  /** 研修中の1レッスンの支払額（円）。研修の間のレッスンは、歩合率ではなくこの額を払う */
  trainingPay?: number;
  /** 研修を始めた日（YYYY-MM-DD・日本時間。担当者マスタで「研修中」をオンにした日） */
  trainingFrom?: string;
  /** 研修を終えた日（オフにした日の前の日）。空なら研修中 */
  trainingUntil?: string;
  /**
   * 新しい条件の対面の歩合率（％。例 45）。2026-12-17〜「これから入る人だけ」。入っている人はオンライン 70%。
   * 列は new_terms_rate（commission_rate とは別。commission_rate は計算に使われていない古い値が残っているため）。
   */
  newTermsRate?: number;
  /** チーム（'english' ＝ グローバルチーム（英語などで教えるトレーナー）。サムがまとめる）。スケジュールの絞り込みに使う（2026-12-18〜） */
  team?: string;
  /** トレーナー応募の LINE の通知を受け取る（管理者には別に届く。2026-12-18〜 サム） */
  notifyRecruit: boolean;
  /** お客さまのお問い合わせ・体験予約・入会・同意の LINE の通知を受け取る（管理者には別に届く。2026-12-18〜 野口） */
  notifyCustomer: boolean;
  /** 英語のお客さま（英語の入会フォーム・英語の同意ボタン）の LINE の通知を受け取る（2026-12-19〜 サム）。日本語の分は notifyCustomer */
  notifyCustomerEn: boolean;
  /** ポータルから届く LINE を英語で受け取る（英語の上・日本語の下に並べる。2026-12-20〜 サム・カール・ルーク）。列は line_lang = 'en' */
  lineEnglish: boolean;
  lineUserId?: string;
  lineLinkCode?: string;
  createdAt: string;
}

type DbRow = {
  id: string;
  name: string;
  email: string | null;
  role: string | null;
  note: string | null;
  avatar_url: string | null;
  auth_user_id: string | null;
  is_admin: boolean;
  is_owner?: boolean | null;
  lesson_reminder?: boolean | null;
  line_notify?: boolean | null;
  commission_rate?: number | null;
  commission_pay_day?: number | null;
  invoice_number?: string | null;
  birth_date?: string | null;
  languages?: string | null;
  training_pay?: number | null;
  training_until?: string | null;
  training_from?: string | null;
  new_terms_rate?: number | null;
  team?: string | null;
  notify_recruit?: boolean | null;
  notify_customer?: boolean | null;
  notify_customer_en?: boolean | null;
  line_lang?: string | null;
  line_user_id?: string | null;
  line_link_code?: string | null;
  created_at: string;
};

function fromDb(row: DbRow): Member {
  return {
    id:         row.id,
    name:       row.name,
    email:      row.email        ?? undefined,
    role:       row.role         ?? undefined,
    note:       row.note         ?? undefined,
    avatarUrl:  row.avatar_url   ?? undefined,
    authUserId: row.auth_user_id ?? undefined,
    isAdmin:    row.is_admin,
    isOwner:    row.is_owner ?? false,
    lessonReminder: row.lesson_reminder ?? true,
    lineNotify:     row.line_notify ?? true,
    commissionRate: row.commission_rate ?? undefined,
    commissionPayDay: row.commission_pay_day ?? undefined,
    invoiceNumber: row.invoice_number ?? undefined,
    birthDate:  row.birth_date   ?? undefined,
    languages:  row.languages    ?? undefined,
    trainingPay:   row.training_pay   ?? undefined,
    trainingUntil: row.training_until ?? undefined,
    trainingFrom:  row.training_from  ?? undefined,
    newTermsRate:  row.new_terms_rate ?? undefined,
    team:          row.team ?? undefined,
    notifyRecruit:  row.notify_recruit === true,
    notifyCustomer: row.notify_customer === true,
    notifyCustomerEn: row.notify_customer_en === true,
    lineEnglish: row.line_lang === "en",
    lineUserId:   row.line_user_id   ?? undefined,
    lineLinkCode: row.line_link_code ?? undefined,
    createdAt:  row.created_at,
  };
}

// line_user_id / line_link_code 列が未追加（マイグレーション未適用）でも落ちないための判定。
// スキーマ関連エラーはメッセージに列名が出ないことがあるためコードでも判定する。
function isMissingLineColumn(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return /line_user_id|line_link_code/i.test(err.message ?? "") || err.code === "PGRST204" || err.code === "42703";
}

// commission_pay_day 列が未追加（マイグレーション未適用）でも担当者の登録・編集を止めないための判定
function isMissingPayDayColumn(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return /commission_pay_day/i.test(err.message ?? "") || err.code === "PGRST204" || err.code === "42703";
}

async function getMembersUncached(): Promise<Member[]> {
  const { data, error } = await createAdminClient()
    .from("members")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) throw error;
  const members = (data as DbRow[]).map(fromDb);
  const president = members.filter((m) => m.role?.includes("社長"));
  const others    = members.filter((m) => !m.role?.includes("社長"));
  return [...president, ...others];
}

export async function getMember(id: string): Promise<Member | null> {
  const { data, error } = await createAdminClient()
    .from("members")
    .select("*")
    .eq("id", id)
    .single();
  if (error || !data) return null;
  return fromDb(data as DbRow);
}

export async function getMemberByEmail(email: string): Promise<Member | null> {
  const { data, error } = await createAdminClient()
    .from("members")
    .select("*")
    .eq("email", email)
    .single();
  if (error || !data) return null;
  return fromDb(data as DbRow);
}

export async function addMember(
  data: Omit<Member, "id" | "createdAt" | "notifyRecruit" | "notifyCustomer" | "notifyCustomerEn" | "lineEnglish">
): Promise<Member> {
  const client = createAdminClient();
  const base = {
    name:         data.name,
    email:        data.email      ?? null,
    role:         data.role       ?? null,
    note:         data.note       ?? null,
    avatar_url:   data.avatarUrl  ?? null,
    auth_user_id: data.authUserId ?? null,
    is_admin:     data.isAdmin,
    commission_rate: data.commissionRate ?? null,
    invoice_number: data.invoiceNumber ?? null,
  };
  const payDay = { commission_pay_day: normalizePayDay(data.commissionPayDay ?? DEFAULT_COMMISSION_PAY_DAY) };
  let { data: row, error } = await client.from("members").insert({ ...base, ...payDay }).select().single();
  if (error && isMissingPayDayColumn(error)) {
    ({ data: row, error } = await client.from("members").insert(base).select().single());
  }
  if (error) throw error;
  return fromDb(row as DbRow);
}

export async function updateMember(
  id: string,
  data: Partial<Omit<Member, "id" | "createdAt" | "commissionRate" | "birthDate" | "languages" | "trainingPay" | "trainingUntil" | "trainingFrom" | "newTermsRate" | "team">> & { team?: string | null; commissionRate?: number | null; birthDate?: string | null; languages?: string | null; trainingPay?: number | null; trainingUntil?: string | null; trainingFrom?: string | null; newTermsRate?: number | null }
): Promise<Member | null> {
  const patch: Record<string, unknown> = {};
  if (data.name       !== undefined) patch.name         = data.name;
  if (data.email      !== undefined) patch.email        = data.email      ?? null;
  if (data.role       !== undefined) patch.role         = data.role       ?? null;
  if (data.note       !== undefined) patch.note         = data.note       ?? null;
  if (data.avatarUrl  !== undefined) patch.avatar_url   = data.avatarUrl  ?? null;
  if (data.authUserId !== undefined) patch.auth_user_id = data.authUserId ?? null;
  if (data.isAdmin    !== undefined) patch.is_admin     = data.isAdmin;
  if (data.isOwner    !== undefined) patch.is_owner     = data.isOwner;
  if (data.lessonReminder !== undefined) patch.lesson_reminder = data.lessonReminder;
  if (data.lineNotify     !== undefined) patch.line_notify     = data.lineNotify;
  if (data.commissionRate !== undefined) patch.commission_rate = data.commissionRate ?? null;
  if (data.commissionPayDay !== undefined) patch.commission_pay_day = normalizePayDay(data.commissionPayDay);
  if (data.invoiceNumber  !== undefined) patch.invoice_number  = data.invoiceNumber  ?? null;
  if (data.birthDate      !== undefined) patch.birth_date      = data.birthDate      ?? null;
  if (data.languages      !== undefined) patch.languages       = data.languages      ?? null;
  if (data.trainingPay    !== undefined) patch.training_pay    = data.trainingPay    ?? null;
  if (data.trainingUntil  !== undefined) patch.training_until  = data.trainingUntil  ?? null;
  if (data.trainingFrom   !== undefined) patch.training_from   = data.trainingFrom   ?? null;
  if (data.newTermsRate   !== undefined) patch.new_terms_rate  = data.newTermsRate   ?? null;
  if (data.team           !== undefined) patch.team            = data.team           ?? null;
  if (data.notifyRecruit  !== undefined) patch.notify_recruit  = data.notifyRecruit;
  if (data.notifyCustomer !== undefined) patch.notify_customer = data.notifyCustomer;
  if (data.notifyCustomerEn !== undefined) patch.notify_customer_en = data.notifyCustomerEn;
  if (data.lineEnglish !== undefined) patch.line_lang = data.lineEnglish ? "en" : null;

  const client = createAdminClient();
  let { data: row, error } = await client.from("members").update(patch).eq("id", id).select().single();
  // training_* 列が未適用の環境では、その列を外して再試行（担当者の編集自体は止めない）
  if (error && /training_(pay|until|from)/i.test(error.message ?? "") && ("training_pay" in patch || "training_until" in patch || "training_from" in patch)) {
    const { training_pay, training_until, training_from, ...rest } = patch;
    void training_pay; void training_until; void training_from;
    ({ data: row, error } = await client.from("members").update(rest).eq("id", id).select().single());
  }
  // new_terms_rate 列が未適用の環境では、その列を外して再試行（担当者の編集自体は止めない）
  if (error && /new_terms_rate/i.test(error.message ?? "") && "new_terms_rate" in patch) {
    const { new_terms_rate, ...rest } = patch;
    void new_terms_rate;
    ({ data: row, error } = await client.from("members").update(rest).eq("id", id).select().single());
  }
  // languages 列が未適用の環境では、その列を外して再試行（担当者の編集自体は止めない）
  if (error && /languages/i.test(error.message ?? "") && "languages" in patch) {
    const { languages, ...rest } = patch;
    void languages;
    ({ data: row, error } = await client.from("members").update(rest).eq("id", id).select().single());
  }
  // birth_date 列が未適用の環境では、その列を外して再試行（担当者の編集自体は止めない）
  if (error && /birth_date/i.test(error.message ?? "") && "birth_date" in patch) {
    const { birth_date, ...rest } = patch;
    void birth_date;
    ({ data: row, error } = await client.from("members").update(rest).eq("id", id).select().single());
  }
  // line_notify 列が未適用の環境では、その列を外して再試行（担当者の編集自体は止めない）
  if (error && /line_notify/i.test(error.message ?? "")) {
    const { line_notify, ...rest } = patch;
    void line_notify;
    ({ data: row, error } = await client.from("members").update(rest).eq("id", id).select().single());
  }
  // commission_pay_day 列が未適用のときも同じく、その列だけ外して再試行
  if (error && isMissingPayDayColumn(error) && "commission_pay_day" in patch) {
    const { commission_pay_day, ...rest } = patch;
    void commission_pay_day;
    ({ data: row, error } = await client.from("members").update(rest).eq("id", id).select().single());
  }
  if (error) throw error;
  return fromDb(row as DbRow);
}

export async function getMemberByAuthUserId(authUserId: string): Promise<Member | null> {
  // auth_user_id が万一重複していても落ちないよう、最初の1件を返す（.single() は複数件で例外）
  const { data, error } = await createAdminClient()
    .from("members")
    .select("*")
    .eq("auth_user_id", authUserId)
    .order("created_at", { ascending: true })
    .limit(1);
  if (error || !data || data.length === 0) return null;
  return fromDb(data[0] as DbRow);
}

/**
 * 管理者は2段階認証が必須（2026-12-18 尚樹「パスワードのセキュリティ上げる」→「やって」）。
 * 止めるとき（認証アプリを失くした管理者がほかにいない等の非常時）：Vercel の環境変数 ADMIN_MFA=off。
 */
export function adminMfaRequired(): boolean {
  return (process.env.ADMIN_MFA ?? "").trim().toLowerCase() !== "off";
}

/** ログインしている人と、2段階認証が済んでいるか（aal2）・最初のパスワードのままか（mustSet）。/mfa・/first-password が使う */
export async function getSessionMember(): Promise<{ member: Member | null; aal2: boolean; mustSet: boolean }> {
  const supabase = await createAuthClient();
  // getUser() だと毎回 認証サーバーへの往復が1回増える（middleware でも確かめているので2回目）。
  // getClaims() は鍵が公開鍵方式なら手元で確かめる（違えば getUser() と同じ問い合わせになるだけ）。2026-12-01
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return { member: null, aal2: false, mustSet: false };
  const aal2 = (data?.claims as { aal?: string } | undefined)?.aal === "aal2";
  const mustSet = portalStateOf(data?.claims?.app_metadata) === "must_set";
  return { member: await getMemberByAuthUserId(userId), aal2, mustSet };
}

/**
 * 2段階認証が要る人：管理者と、受付の担当（サム・野口。お客さまとトレーナーの連絡先を全員分見られるため。
 * 2027-01-02 尚樹「2段階認証を付けてよい」）。
 */
export function mfaRequiredFor(m: Pick<Member, "id" | "isAdmin"> | null): boolean {
  return !!m && adminMfaRequired() && canReception(m);
}

/** 2段階認証が要るのに、済んでいない（/mfa へ送る） */
export function needsMfa(m: Pick<Member, "id" | "isAdmin"> | null, aal2: boolean): boolean {
  return mfaRequiredFor(m) && !aal2;
}

async function getCurrentMemberUncached(): Promise<Member | null> {
  const { member, aal2, mustSet } = await getSessionMember();
  // 最初のパスワードのままの人は、自分で決めるまでログインしていない扱い（入口の middleware.ts でも止めている）
  if (mustSet) return null;
  // 2段階認証が要る人（管理者・サム・野口）でまだなら、ログインしていない扱い（画面・サーバーアクションのどちらからも使えない）
  if (needsMfa(member, aal2)) return null;
  return member;
}

export async function getCurrentIsAdmin(): Promise<boolean> {
  const member = await getCurrentMember();
  return member?.isAdmin ?? false;
}

/** 管理者でなければ例外を投げる。変更系サーバーアクションのガードに使用 */
/** 管理者か受付の担当（サム・野口。lib/pipeline-access.ts）。誰が操作したかを返す */
export async function requireReception(): Promise<{ id: string; isAdmin: boolean }> {
  const me = await getCurrentMember();
  if (!me) throw new ActionError("ログインし直してください");
  if (!canReception(me)) throw new ActionError("見るだけの権限です（直せるのは、サム・野口・管理者です）");
  return { id: me.id, isAdmin: !!me.isAdmin };
}

export async function requireAdmin(): Promise<void> {
  if (!(await getCurrentIsAdmin())) throw new ActionError("権限がありません（管理者のみ実行できます）");
}

// ─── LINE通知連携 ─────────────────────────────────────
const LINK_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 紛らわしい文字を除外
function genLinkCode(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += LINK_CODE_CHARS[Math.floor(Math.random() * LINK_CODE_CHARS.length)];
  return s;
}

/** 連携コードから担当者を引く */
export async function getMemberByLinkCode(code: string): Promise<Member | null> {
  const { data, error } = await createAdminClient()
    .from("members").select("*").eq("line_link_code", code).limit(1);
  if (error || !data || data.length === 0) return null;
  return fromDb(data[0] as DbRow);
}

/** LINEユーザーIDから担当者を引く */
export async function getMemberByLineUserId(lineUserId: string): Promise<Member | null> {
  const { data, error } = await createAdminClient()
    .from("members").select("*").eq("line_user_id", lineUserId).limit(1);
  if (error || !data || data.length === 0) return null;
  return fromDb(data[0] as DbRow);
}

/** 担当者の連携コードを取得（無ければ生成して保存）。マイグレーション未適用なら null。 */
export async function ensureMemberLinkCode(id: string): Promise<string | null> {
  const member = await getMember(id);
  if (member?.lineLinkCode) return member.lineLinkCode;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = genLinkCode();
    const { error } = await createAdminClient().from("members").update({ line_link_code: code }).eq("id", id);
    if (!error) return code;
    if (isMissingLineColumn(error)) return null;          // 列未追加
    if (error.code !== "23505") throw error;               // 重複以外は致命的
  }
  return null;
}

/** 連携コードを再発行する */
export async function resetMemberLinkCode(id: string): Promise<string | null> {
  const { error } = await createAdminClient().from("members").update({ line_link_code: null }).eq("id", id);
  if (error && isMissingLineColumn(error)) return null;
  if (error) throw error;
  return ensureMemberLinkCode(id);
}

/** LINEユーザーIDを担当者に紐付け（null で連携解除） */
export async function setMemberLineUserId(id: string, lineUserId: string | null): Promise<boolean> {
  const { error } = await createAdminClient().from("members").update({ line_user_id: lineUserId }).eq("id", id);
  if (error) {
    if (isMissingLineColumn(error)) return false;
    throw error;
  }
  return true;
}

export async function deleteMember(id: string): Promise<void> {
  const { error } = await createAdminClient()
    .from("members")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

/**
 * 同じリクエストの中では1回だけ読む（React の cache）。
 *
 * 1ページ表示するのに、レイアウト・ページ・サーバーアクションが
 * それぞれ同じ表を取りに行っていた。中身は同じなので、最初の1回を使い回す。
 * 次のリクエストでは必ず読み直すので、画面が古くなることはない。
 */
export const getMembers = cache(getMembersUncached);

/**
 * 同じリクエストの中では1回だけ読む（React の cache）。
 *
 * 1ページ表示するのに、レイアウト・ページ・サーバーアクションが
 * それぞれ同じ表を取りに行っていた。中身は同じなので、最初の1回を使い回す。
 * 次のリクエストでは必ず読み直すので、画面が古くなることはない。
 */
export const getRealMember = cache(getCurrentMemberUncached);

/**
 * 「トレーナーの見え方で見る」（lib/view-as.ts）。本当にログインしているのが代表で、見え方のクッキーがあるときだけ、
 * その人として返す。保存はデータベースの入口で止まる（lib/supabase.ts）。
 */
export const getViewAs = cache(async (): Promise<{ real: Member; target: Member } | null> => {
  const real = await getRealMember();
  if (!real?.isOwner) return null;
  const { cookies } = await import("next/headers");
  const { VIEW_AS_COOKIE } = await import("./view-as");
  const id = (await cookies()).get(VIEW_AS_COOKIE)?.value;
  if (!id || id === real.id) return null;
  const target = await getMember(id).catch(() => null);
  return target ? { real, target } : null;
});

export const getCurrentMember = cache(async (): Promise<Member | null> => {
  const va = await getViewAs();
  return va ? va.target : getRealMember();
});

/**
 * 画面に渡す担当者の一覧（2026-12-23 尚樹「他のトレーナーが見てもしゃあない表示が多すぎる」）。
 * 管理者にはそのまま。管理者でない人には、自分以外の人の 歩合・新しい条件の歩合・研修の額・支払日・
 * インボイス番号・生年月日・LINE のつながり を渡さない（画面に出していなくても、ページの中に入っていたため）。
 */
export function membersForViewer(members: Member[], viewer: Pick<Member, "id" | "isAdmin"> | null | undefined): Member[] {
  if (viewer?.isAdmin) return members;
  return members.map((m) => m.id === viewer?.id ? m : {
    ...m,
    commissionRate: undefined, newTermsRate: undefined, trainingPay: undefined, commissionPayDay: undefined,
    invoiceNumber: undefined, birthDate: undefined, lineUserId: undefined, lineLinkCode: undefined,
  });
}

/** 今の人に合わせた担当者の一覧（membersForViewer） */
export async function getMembersForViewer(): Promise<Member[]> {
  const [members, me] = await Promise.all([getMembers(), getCurrentMember()]);
  return membersForViewer(members, me);
}

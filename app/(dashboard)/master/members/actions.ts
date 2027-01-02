"use server";
import { initialPasswordProblem, passwordProblem } from "@/lib/password-rules";
import { syncPortalState } from "@/lib/portal-state";
import { localizeError } from "@/lib/run-action";

import { revalidatePath } from "next/cache";
import { addMember, updateMember, deleteMember, getMember, getMemberByAuthUserId, getCurrentIsAdmin, getCurrentMember, requireAdmin } from "@/lib/members";
import { saveMemberAvatar, deleteMemberAvatar } from "@/lib/upload";
import { createAdminClient } from "@/lib/supabase";
import { logActivity } from "@/lib/activity-logs";
import { hasMemberPrivate, readMemberPrivate, saveMemberPrivate } from "@/lib/member-private";
import { DEFAULT_COMMISSION_PAY_DAY, normalizePayDay } from "@/lib/commission-pay-date";
import { readMemberWorkInfo, saveMemberWorkInfo } from "@/lib/member-work-info";
import { canReception } from "@/lib/pipeline-access";
import { AVATAR_TYPES, AVATAR_MAX_SIZE } from "@/lib/upload";

/** 写真が保存できなかったときに、何が悪かったのか分かる文言にする */
function avatarFailureMessage(file: File): string {
  const mb = (file.size / 1024 / 1024).toFixed(1);
  if (!AVATAR_TYPES.includes(file.type)) {
    return `この写真の形式（${file.type || "不明"}）には対応していません。JPEG・PNG・WebP のいずれかを選んでください`;
  }
  if (file.size > AVATAR_MAX_SIZE) {
    return `写真が大きすぎます（${mb}MB）。5MB以下の写真を選んでください`;
  }
  return "写真を保存できませんでした。もう一度お試しください（何度も出る場合は別の写真でお試しください）";
}

/** 同じ場所に上書きしたか。上書きなら消してはいけない（消すと今入れた写真が消える） */
function sameStoragePath(oldUrl: string, newUrl: string): boolean {
  const strip = (u: string) => u.split("?")[0];
  return strip(oldUrl) === strip(newUrl);
}

/** 日本時間の今日（YYYY-MM-DD）から n 日ずらした日 */
function jstDay(offsetDays = 0): string {
  return new Date(Date.now() + 9 * 3600 * 1000 + offsetDays * 86400 * 1000).toISOString().slice(0, 10);
}

/**
 * 研修中の歩合のオン／オフ（2026-11-23 尚樹「タイミング見て自分で切り替えられる方がいい」）。
 * - オンにした … 始めた日＝今日（研修中の人は前の始めた日のまま）、終えた日は空。1回の額を入れ直す
 * - オフにした … 終えた日＝昨日（今日のレッスンから通常の歩合）。始めた日と額は残す（研修中のレッスンは研修の額のまま）
 * 欄が無いフォーム（新規登録など）からは undefined（触らない）。
 */
function decideTraining(
  formData: FormData,
  existing: { trainingPay?: number; trainingFrom?: string; trainingUntil?: string } | null,
): { trainingPay: number | null; trainingFrom: string | null; trainingUntil: string | null } | undefined {
  if (formData.get("trainingField") === null) return undefined;
  const on = formData.get("trainingOn") === "on";
  const ongoing = existing?.trainingPay != null && !!existing.trainingFrom && !existing.trainingUntil;
  if (on) {
    const raw = ((formData.get("trainingPay") as string | null) ?? "").trim().replace(/[,，円]/g, "");
    const pay = Number(raw);
    if (raw === "" || !Number.isFinite(pay) || pay < 0) return undefined;   // 額が無ければ何も変えない（画面で必須）
    return { trainingPay: Math.round(pay), trainingFrom: ongoing ? existing!.trainingFrom! : jstDay(0), trainingUntil: null };
  }
  if (!ongoing) return undefined;   // もともと研修中でなければ何もしない（前の研修の記録を消さない）
  return { trainingPay: existing!.trainingPay!, trainingFrom: existing!.trainingFrom!, trainingUntil: jstDay(-1) };
}

/**
 * 話せる言語。チェック（日本語・English）と「その他」の欄を「・」でつないで1つの文にする。
 * 欄が無いフォームからは undefined（触らない）。何も選ばなければ null（消す）。
 */
function readLanguages(formData: FormData): string | null | undefined {
  if (formData.get("languagesField") === null) return undefined;
  const picked = formData.getAll("language").map((v) => String(v).trim()).filter(Boolean);
  const other = String(formData.get("languageOther") ?? "")
    .split(/[、,・/／]/).map((v) => v.trim()).filter(Boolean);
  const all = Array.from(new Set([...picked, ...other]));
  return all.length > 0 ? all.join("・") : null;
}

/**
 * 新しい条件の対面の歩合率（％）。2026-12-17〜「これから入る人だけ」。
 * 欄が無いフォームからは undefined（触らない）。空なら null（今までの条件）。1〜100 以外は触らない。
 */
function readNewRate(formData: FormData): number | null | undefined {
  if (formData.get("newRateField") === null) return undefined;
  const raw = String(formData.get("newRate") ?? "").trim().replace(/[%％]/g, "");
  if (raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1 || n > 100) return undefined;
  return Math.round(n);
}

/** コミッションの支払日（月末じめ翌月のこの日）。空欄や変な値は既定の25日に寄せる */
function readPayDay(formData: FormData): number {
  const raw = (formData.get("commissionPayDay") as string)?.trim();
  if (!raw) return DEFAULT_COMMISSION_PAY_DAY;
  return normalizePayDay(Number(raw));
}

/** 最初のパスワードの印。本人が自分で決めるまで、ほかの画面は開けない（lib/portal-gate.ts） */
const FIRST_PASSWORD = { portal: "must_set" };

/** 同じメールのアカウントがもうあるとき。ほかの担当者のものなら断る */
async function takeOverAuthUser(email: string, password: string): Promise<{ id: string } | { error: string }> {
  const admin = createAdminClient();
  const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const found = list?.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  if (!found) return { error: "アカウントが見つかりません" };
  if (await getMemberByAuthUserId(found.id)) return { error: "このメールアドレスは、ほかの担当者が使っています" };
  const { error } = await admin.auth.admin.updateUserById(found.id, { password, app_metadata: FIRST_PASSWORD, ban_duration: "none" });
  return error ? { error: error.message } : { id: found.id };
}

export async function createMember(formData: FormData): Promise<{ error: string } | void> {
  await requireAdmin();
  const name = (formData.get("name") as string)?.trim();
  if (!name) return;

  const email    = (formData.get("email")    as string)?.trim() || undefined;
  const role     = (formData.get("role")     as string)?.trim() || undefined;
  const note     = (formData.get("note")     as string)?.trim() || undefined;
  const invoiceNumber = (formData.get("invoiceNumber") as string)?.trim() || undefined;
  const commissionPayDay = readPayDay(formData);
  const password = (formData.get("password") as string)?.trim() || undefined;
  const callerIsAdmin = await getCurrentIsAdmin();
  const isAdmin = callerIsAdmin && formData.get("isAdmin") === "on";

  const pwProblem1 = password ? initialPasswordProblem(password) : null;
  if (pwProblem1) return { error: await localizeError(pwProblem1) };

  const avatarFile = formData.get("avatar") as File | null;
  let avatarUrl: string | undefined;
  if (avatarFile && avatarFile.size > 0) {
    avatarUrl = (await saveMemberAvatar(avatarFile, crypto.randomUUID())) ?? undefined;
    // 保存できなかったときに黙って写真なしで登録すると、
    // 「何回やっても写真が付かない」のに理由が分からない状態になる
    if (!avatarUrl) return { error: avatarFailureMessage(avatarFile) };
  }

  let authUserId: string | undefined;
  if (email && password) {
    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: FIRST_PASSWORD,
    });
    if (!error && data.user) {
      authUserId = data.user.id;
    } else if (error?.message?.includes("already been registered")) {
      // 同じメールのアカウントがもうある。入れたパスワードに付け替えて（前の持ち主のパスワードを残さない）つなぐ
      const r = await takeOverAuthUser(email, password);
      if ("error" in r) return { error: await localizeError(`ログイン用アカウントの作成に失敗しました: ${r.error}`) };
      authUserId = r.id;
    } else if (error) {
      // 認証アカウントの作成に失敗したら担当者は作らず、エラーを返す
      return { error: await localizeError(`ログイン用アカウントの作成に失敗しました: ${error.message}`) };
    }
  }

  const created = await addMember({ name, email, role, note, invoiceNumber, commissionPayDay, avatarUrl, authUserId, isAdmin, isOwner: false, lessonReminder: true, lineNotify: true });
  // 住所・電話番号（2026-12-20〜）。何か入っているときだけ保存する
  const priv = readMemberPrivate(formData);
  if (priv && hasMemberPrivate(priv)) await saveMemberPrivate(created.id, priv);
  await logActivity({ action: "create", entityType: "member", entityId: created.id, summary: `担当者を追加: ${name}` });
  revalidatePath("/master/members");
}

export async function updateMemberAction(id: string, formData: FormData): Promise<{ error: string } | void> {
  const name = (formData.get("name") as string)?.trim();
  if (!name) return;

  const email       = (formData.get("email")    as string)?.trim() || undefined;
  const role        = (formData.get("role")     as string)?.trim() || undefined;
  const note        = (formData.get("note")     as string)?.trim() || undefined;
  const invoiceNumber = (formData.get("invoiceNumber") as string)?.trim() || undefined;
  const commissionPayDay = readPayDay(formData);
  // 生年月日は空なら消す（null）。欄が無いフォームからは触らない
  const birthRaw = formData.get("birthDate");
  const birthDate = birthRaw === null ? undefined : ((birthRaw as string).trim() || null);
  const languages = readLanguages(formData);
  const newPassword   = (formData.get("password") as string)?.trim() || undefined;
  const [existing, callerIsAdmin, currentMember] = await Promise.all([getMember(id), getCurrentIsAdmin(), getCurrentMember()]);
  if (!callerIsAdmin && currentMember?.id !== id) throw new Error("権限がありません");
  const isAdmin = callerIsAdmin ? formData.get("isAdmin") === "on" : existing?.isAdmin ?? false;
  // 管理者がほかの人に付けるのは「最初のパスワード」。本人が次に開いたとき、自分で決める画面が出る（2027-01-01）
  const setsForOther = callerIsAdmin && currentMember?.id !== id;
  const training = callerIsAdmin ? decideTraining(formData, existing) : undefined;
  const newRate  = callerIsAdmin ? readNewRate(formData) : undefined;
  // チームと通知の受け持ちは管理者だけ。欄が無いフォームからは触らない（2026-12-18〜）
  const teamNotify = callerIsAdmin && formData.get("teamNotifyField") !== null
    ? {
        team: formData.get("teamEnglish") === "on" ? "english" : null,
        notifyRecruit: formData.get("notifyRecruit") === "on",
        notifyCustomer: formData.get("notifyCustomer") === "on",
        notifyCustomerEn: formData.get("notifyCustomerEn") === "on",
        lineEnglish: formData.get("lineEnglish") === "on",
      }
    : undefined;
  // オーナー（歩合の対象外）の切り替えは管理者のみ
  const isOwner = callerIsAdmin ? formData.get("isOwner") === "on" : existing?.isOwner ?? false;
  // レッスンのリマインドは本人も切り替えられる（自分宛の通知なので）
  const lessonReminder = formData.get("lessonReminder") === "on";
  const lineNotify     = formData.get("lineNotify")     === "on";

  const pwProblem2 = !newPassword ? null : setsForOther ? initialPasswordProblem(newPassword) : passwordProblem(newPassword, email ?? existing?.email);
  if (pwProblem2) return { error: await localizeError(pwProblem2) };

  const avatarFile = formData.get("avatar") as File | null;
  let avatarUrl: string | undefined;
  if (avatarFile && avatarFile.size > 0) {
    // 先に消すと、保存に失敗したときに元の写真まで無くなる。新しいのが入ってから消す
    avatarUrl = (await saveMemberAvatar(avatarFile, id)) ?? undefined;
    if (!avatarUrl) return { error: avatarFailureMessage(avatarFile) };
    if (existing?.avatarUrl && !sameStoragePath(existing.avatarUrl, avatarUrl)) {
      await deleteMemberAvatar(existing.avatarUrl);
    }
  }

  let authUserId = existing?.authUserId;
  if (newPassword) {
    const admin = createAdminClient();
    if (authUserId) {
      const { error } = await admin.auth.admin.updateUserById(authUserId, {
        password: newPassword,
        ...(email && { email }),
        // 止めてあるアカウントも、ここでパスワードを入れ直せば使えるようになる
        ...(setsForOther && { app_metadata: FIRST_PASSWORD, ban_duration: "none" }),
      });
      if (error) return { error: await localizeError(`ログイン用アカウントの更新に失敗しました: ${error.message}`) };
    } else if (email) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password: newPassword,
        email_confirm: true,
        app_metadata: FIRST_PASSWORD,
      });
      if (!error && data.user) {
        authUserId = data.user.id;
      } else if (error?.message?.includes("already been registered")) {
        const r = await takeOverAuthUser(email, newPassword);
        if ("error" in r) return { error: await localizeError(`ログイン用アカウントの作成に失敗しました: ${r.error}`) };
        authUserId = r.id;
      } else if (error) {
        return { error: await localizeError(`ログイン用アカウントの作成に失敗しました: ${error.message}`) };
      }
    }
  } else if (email && authUserId && email !== existing?.email) {
    const admin = createAdminClient();
    await admin.auth.admin.updateUserById(authUserId, { email });
  }

  await updateMember(id, {
    name,
    email,
    role,
    note,
    invoiceNumber,
    // 支払日を決めるのは管理者だけ（2026-12-23 尚樹）。本人が送った値は使わない
    commissionPayDay: callerIsAdmin ? commissionPayDay : existing?.commissionPayDay,
    isAdmin,
    isOwner,
    lessonReminder,
    lineNotify,
    ...(birthDate !== undefined && { birthDate }),
    ...(languages !== undefined && { languages }),
    // 研修中の歩合は支払いの条件なので管理者だけ。欄が無いフォームからは触らない
    ...(callerIsAdmin && training !== undefined && training),
    // 新しい条件の歩合も支払いの条件なので管理者だけ
    ...(callerIsAdmin && newRate !== undefined && { newTermsRate: newRate }),
    ...(teamNotify ?? {}),
    ...(avatarUrl  !== undefined && { avatarUrl }),
    ...(authUserId !== existing?.authUserId && { authUserId }),
  });
  // 管理者にした・外したときは、ログインの印も合わせる（lib/portal-gate.ts）
  if (authUserId) await syncPortalState(authUserId, { id, isAdmin });
  // 住所・電話番号（2026-12-20〜）。管理者か本人だけ（上で確かめ済み）。欄が無いフォームからは触らない
  const priv = readMemberPrivate(formData);
  if (priv) await saveMemberPrivate(id, priv);
  await logActivity({ action: "update", entityType: "member", entityId: id, summary: `担当者を編集: ${name}` });
  revalidatePath("/master/members");
}

export async function deleteMemberAction(id: string) {
  if (!(await getCurrentIsAdmin())) throw new Error("権限がありません");
  const existing = await getMember(id);
  if (existing?.avatarUrl) await deleteMemberAvatar(existing.avatarUrl);
  if (existing?.authUserId) {
    await createAdminClient().auth.admin.deleteUser(existing.authUserId);
  }
  await deleteMember(id);
  await logActivity({ action: "delete", entityType: "member", entityId: id, summary: `担当者を削除: ${existing?.name ?? ""}` });
  revalidatePath("/master/members");
}

/**
 * 2段階認証をやり直す（管理者だけ。2026-12-18〜）。その人の認証アプリの登録を消す。
 * 次にログインしたとき、2段階認証が要る人（管理者・サム・野口）は、もう一度はじめから設定する。認証アプリを失くした・機種を替えたとき用。
 */
export async function resetMfaAction(id: string): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();
  const target = await getMember(id);
  if (!target?.authUserId) return { ok: false, error: "ログイン用のアカウントがありません" };
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: target.authUserId });
  if (error) return { ok: false, error: `読めませんでした：${error.message}` };
  for (const f of data?.factors ?? []) {
    const { error: e } = await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId: target.authUserId });
    if (e) return { ok: false, error: `消せませんでした：${e.message}` };
  }
  const me = await getCurrentMember();
  await logActivity({ action: "update", entityType: "member", entityId: id, summary: `2段階認証をやり直し: ${target.name}`, memberId: me?.id, memberName: me?.name }).catch(() => {});
  return { ok: true };
}

/**
 * 対応エリア・行ける時間帯・メモを保存（2026-12-25 尚樹「エリアや行ける時間帯を、一覧でパッと見られるように」）。
 * 直せるのは 管理者・受付の担当（サム・野口）・本人。ほかの人の分は直せない。
 */
export async function saveWorkInfoAction(id: string, formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const [target, me] = await Promise.all([getMember(id), getCurrentMember()]);
  if (!me) return { ok: false, error: await localizeError("ログインが必要です") };
  if (!target) return { ok: false, error: await localizeError("担当者が見つかりません") };
  if (!(me.isAdmin || canReception(me) || me.id === id)) {
    return { ok: false, error: await localizeError("この人のエリア・時間帯を直す権限がありません") };
  }
  const r = await saveMemberWorkInfo(id, readMemberWorkInfo(formData), me.id);
  if (r.error) return { ok: false, error: await localizeError("エリア・時間帯を保存できませんでした。時間をおいて、もう一度お試しください") };
  await logActivity({ action: "update", entityType: "member", entityId: id, summary: `エリア・時間帯を更新: ${target.name}`, memberId: me.id, memberName: me.name }).catch(() => {});
  revalidatePath("/master/members");
  return { ok: true };
}

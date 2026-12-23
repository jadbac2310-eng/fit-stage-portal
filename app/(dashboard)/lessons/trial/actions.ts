"use server";

import { staffVenueFees } from "@/lib/venue-fee-guard";
import { toDeliveryMode } from "@/lib/lessons-types";

import { revalidatePath } from "next/cache";
import { addTrialLesson, updateTrialLesson, deleteTrialLesson, getTrialLesson, saveTrialHandoverNote } from "@/lib/trial-lessons";
import type { TrialLessonStatus } from "@/lib/trial-lessons-types";
import { updateCustomer, getCustomer, addCustomer } from "@/lib/customers";
import { isFctCustomer } from "@/lib/customers-types";
import { requireAdmin, requireReception, getCurrentMember } from "@/lib/members";
import { logActivity, getTrialConfirmMailSent, TRIAL_CONFIRM_MAIL_ENTITY } from "@/lib/activity-logs";
import { trialConfirmUrl } from "@/lib/trial-confirm-token";
import { confirmMailHtml } from "@/lib/trial-confirm-mail";
import { isMailConfigured, sendMail } from "@/lib/mailer";
import { parseTrialNote } from "@/lib/trial-note";
import { writePersonalNote } from "@/lib/trial-personal-note";
import { notifyLessonAdded, notifyContracted, notifyOwnerCustomerCreated } from "@/lib/lesson-notify";
import { TRIAL_LESSON_COURSE_NAME } from "@/lib/commissions-types";
import { runAction, ActionError, type ActionResult, localizeError } from "@/lib/run-action";

/**
 * 場所（店舗・レンタルジム）と料金区分をフォームから読む。
 * 料金区分が「体験レッスン」のときは course を null で保存する（既定と同じ意味なので）。
 * レンタルジム代はジムを選んだときだけ保持する。
 */
function readPlaceAndCourse(formData: FormData) {
  const rentalGymId = (formData.get("rentalGymId") as string)?.trim() || null;
  const rgfRaw      = (formData.get("rentalGymFee") as string)?.trim();
  const courseRaw   = (formData.get("course") as string)?.trim();
  const amtRaw      = (formData.get("amount") as string)?.trim();
  const storeFeeRaw = (formData.get("storeFee") as string)?.trim();
  const fctStoreId = (formData.get("fctStoreId") as string)?.trim() || null;
  const fsfRaw     = (formData.get("fctStoreFee") as string)?.trim();
  const avenirStoreId = (formData.get("avenirStoreId") as string)?.trim() || null;
  const asfRaw        = (formData.get("avenirStoreFee") as string)?.trim();
  const storeIdRaw    = (formData.get("storeId") as string)?.trim() || null;
  // FIT STAGE の店舗を選んでいるのに「出張」のまま届いたら、店舗の体験として保存する（レンタルジム等は出張のこともあるので触らない）。
  // 出張のままだと体験料が出張の額（9,900円）になり、入会金も付かない（2026-12-15 平山さん：庄内店なのに出張で保存されていた）。
  let deliveryMode = toDeliveryMode(formData.get("deliveryMode") as string);
  if (deliveryMode === "onsite" && storeIdRaw) deliveryMode = "store";
  return {
    rentalGymId,
    rentalGymFee: rentalGymId && rgfRaw ? parseInt(rgfRaw, 10) : null,
    storeId:      (formData.get("storeId") as string)?.trim() || null,
    storeFee:     (formData.get("storeId") as string)?.trim() && storeFeeRaw ? parseInt(storeFeeRaw, 10) : null,
    deliveryMode,
    fctStoreId,
    fctStoreFee:  fctStoreId && fsfRaw ? parseInt(fsfRaw, 10) : null,
    avenirStoreId,
    avenirStoreFee: avenirStoreId && asfRaw ? parseInt(asfRaw, 10) : null,
    course:       courseRaw && courseRaw !== TRIAL_LESSON_COURSE_NAME ? courseRaw : null,
    amount:       amtRaw ? parseInt(amtRaw, 10) : null,
  };
}

/** フォームの「一緒に受けた方（2人目）」。1人目と同じ人は入れない */
function readPairCustomerId(formData: FormData, customerId: string): string | null {
  const v = (formData.get("pairCustomerId") as string)?.trim() || "";
  return v && v !== customerId ? v : null;
}

/**
 * 2人目のお客さまの「担当営業」を、体験の営業担当にする（2026-11-23 尚樹「自動でサムで良い」）。
 * 営業の10%は 顧客マスタの担当営業 → 成約した体験の営業担当 の順で決まり、2人目は体験の本人ではないため。
 * すでに担当営業が入っている人と、FCT経由の人は触らない。
 */
async function assignPairSales(pairCustomerId: string | null, salesMemberId: string | undefined) {
  if (!pairCustomerId || !salesMemberId) return;
  try {
    const c = await getCustomer(pairCustomerId);
    if (!c || c.salesMemberId || isFctCustomer(c)) return;
    await updateCustomer(pairCustomerId, { salesMemberId });
  } catch {
    // 担当営業を入れられなくても体験の保存は止めない（歩合は体験の2人目からも拾う）
  }
}

/**
 * 体験レッスンの「追加」の中から、新しいお客様を登録する（スタッフ全員が使える。2026-12-05 尚樹「2にしようか」）。
 * 入れるのは名前・電話・メールだけ。料金・請求まわりは入れられない（金額は尚樹に相談してから、管理者が顧客の画面で決める）。
 * 作ったらオーナーの LINE に知らせる（尚樹「顧客がつくられたりしたら俺に通知来るように」）。
 */
export async function createQuickCustomerAction(input: { fullName: string; phoneNumber?: string; email?: string }): Promise<{ ok: true; id: string; name: string } | { ok: false; error: string }> {
  try {
    const me = await getCurrentMember();
    if (!me) return { ok: false, error: await localizeError("ログインし直してください") };
    const fullName = (input.fullName ?? "").trim().slice(0, 100);
    const phoneNumber = (input.phoneNumber ?? "").trim().slice(0, 40);
    const email = (input.email ?? "").trim().slice(0, 200);
    if (!fullName) return { ok: false, error: await localizeError("お名前を入れてください") };
    if (!phoneNumber && !email) return { ok: false, error: await localizeError("電話番号かメールのどちらかを入れてください") };
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: await localizeError("メールの形を確かめてください") };

    const customer = await addCustomer({
      fullName,
      phoneNumber: phoneNumber || undefined,
      email: email || undefined,
      status: "trial",
      customerType: "individual",
      agreedToTerms: false,
    });
    await logActivity({ action: "create", entityType: "customer", entityId: customer.id, summary: `顧客を追加（体験レッスンの画面から）: ${fullName}` });
    await notifyOwnerCustomerCreated({ customerName: fullName, by: me, via: "体験レッスンの「追加」" });
    revalidatePath("/lessons/trial");
    return { ok: true, id: customer.id, name: customer.fullName };
  } catch (e) {
    console.error("[trial] createQuickCustomerAction", e);
    return { ok: false, error: await localizeError("顧客を登録できませんでした。時間をおいて試すか、管理者に連絡してください") };
  }
}

export async function createTrialLessonAction(formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const customerId      = (formData.get("customerId")      as string)?.trim();
    const salesMemberId   = (formData.get("salesMemberId")   as string)?.trim();
    const trainerMemberId = (formData.get("trainerMemberId") as string)?.trim() || undefined;
    const scheduledAt     = (formData.get("scheduledAt")     as string)?.trim();
    const location        = (formData.get("location")        as string)?.trim() || undefined;
    const note            = (formData.get("note")            as string)?.trim() || undefined;
    if (!customerId || !salesMemberId || !scheduledAt) return;
    const pairCustomerId = readPairCustomerId(formData, customerId);

    // 金額を決められるのは管理者だけ。トレーナーが入れても無視して料金区分の単価に従わせる
    const member = await getCurrentMember();
    let placeIn = readPlaceAndCourse(formData);
    // 場所代も、管理者でない人が送ってきた額は使わない（lib/venue-fee-guard.ts）
    if (!member?.isAdmin) placeIn = await staffVenueFees(customerId, placeIn);
    const { rentalGymId, rentalGymFee, storeId, storeFee, fctStoreId, fctStoreFee, avenirStoreId, avenirStoreFee, course, amount, deliveryMode } = placeIn;
    const created = await addTrialLesson({
      customerId, salesMemberId, trainerMemberId, scheduledAt, location, note,
      rentalGymId, rentalGymFee, storeId, storeFee, fctStoreId, fctStoreFee, avenirStoreId, avenirStoreFee, course, deliveryMode,
      amount: member?.isAdmin ? amount : null,
      pairCustomerId,
    });
    await assignPairSales(pairCustomerId, salesMemberId);
    await logActivity({ action: "create", entityType: "trial_lesson", entityId: created.id, summary: `体験レッスンを追加: ${created.customerName}` });
    if (member) {
      await notifyLessonAdded(member, "体験レッスン", [{
        customerName: created.customerName,
        scheduledAt:  created.scheduledAt,
        course:       created.course,
        trainerName:  created.trainerMemberName,
        location:     created.location,
      }]);
    }
    revalidatePath("/lessons/trial");
  });
}

export async function updateTrialLessonAction(id: string, formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    // 管理者と受付の担当（サム・野口）。受付の担当は金額・料金区分を変えられない（今の値のまま）
    const me = await requireReception();
    const customerId      = (formData.get("customerId")      as string)?.trim();
    const salesMemberId   = (formData.get("salesMemberId")   as string)?.trim();
    const trainerMemberId = (formData.get("trainerMemberId") as string)?.trim() || null;
    const scheduledAt     = (formData.get("scheduledAt")     as string)?.trim();
    const location        = (formData.get("location")        as string)?.trim() || null;
    const note            = (formData.get("note")            as string)?.trim() || null;
    let place = readPlaceAndCourse(formData);
    if (!me.isAdmin) {
      const existing = await getTrialLesson(id);
      if (!existing) throw new ActionError("体験レッスンが見つかりません");
      place.amount = existing.amount ?? null;
      place.course = existing.course ?? null;
      // 場所代も、管理者でない人が送ってきた額は使わない（同じ場所なら前の額のまま）
      place = await staffVenueFees(customerId || existing.customerId, place, existing);
    }
    const { rentalGymId, rentalGymFee, storeId, storeFee, fctStoreId, fctStoreFee, avenirStoreId, avenirStoreFee, course, amount, deliveryMode } = place;

    if (!customerId || !salesMemberId || !scheduledAt) return;
    const pairCustomerId = readPairCustomerId(formData, customerId);

    await updateTrialLesson(id, {
      customerId, salesMemberId, trainerMemberId, scheduledAt, location, note,
      rentalGymId, rentalGymFee, storeId, storeFee, fctStoreId, fctStoreFee, avenirStoreId, avenirStoreFee, course, amount, deliveryMode,
      pairCustomerId,
    });
    await assignPairSales(pairCustomerId, salesMemberId);
    await logActivity({ action: "update", entityType: "trial_lesson", entityId: id, summary: "体験レッスンを編集" });
    revalidatePath("/lessons/trial");
  });
}

// 体験レッスンの契約結果（成約/不成立）を記録する。
// 記録できるのは管理者・担当トレーナー・担当営業。種目ログ等のレポートは扱わない。
export async function saveContractResultAction(id: string, formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const [lesson, member] = await Promise.all([getTrialLesson(id), getCurrentMember()]);
    if (!member) throw new ActionError("ログインが必要です");
    if (!lesson) throw new ActionError("体験レッスンが見つかりません");
    const allowed = member.isAdmin
      || (!!lesson.trainerMemberId && lesson.trainerMemberId === member.id)
      || (!!lesson.salesMemberId && lesson.salesMemberId === member.id);
    if (!allowed) {
      throw new ActionError("契約結果を記録できるのは担当トレーナー・担当営業または管理者のみです");
    }

    const contractedRaw = (formData.get("contracted") as string)?.trim();
    const note          = (formData.get("note")       as string)?.trim() || null;

    const contracted: boolean | null =
      contractedRaw === "true"  ? true  :
      contractedRaw === "false" ? false : null;

    await updateTrialLesson(id, { contracted, note, status: "completed" });

    // 契約成功 → 顧客ステータスを「審査中」へ自動変更
    if (contracted === true && lesson.customerId) {
      await updateCustomer(lesson.customerId, { status: "pending" });
    }
    // 2名で受けた体験の2人目も、体験申し込みのままなら「審査中」に（在籍中の人は触らない）
    if (contracted === true && lesson.pairCustomerId) {
      const pair = await getCustomer(lesson.pairCustomerId).catch(() => null);
      if (pair?.status === "trial") await updateCustomer(lesson.pairCustomerId, { status: "pending" });
      await assignPairSales(lesson.pairCustomerId, lesson.salesMemberId);
    }

    // 不成立 → 「体験のみ（入会せず）」に（2026-12-09 尚樹）。体験申し込み・審査中の人だけ（在籍中・退会の人は触らない）。
    // 2名の体験の2人目も同じ。DBの決まり（lost）がまだ無いときは何もしない（記録そのものは止めない）。
    if (contracted === false) {
      for (const cid of [lesson.customerId, lesson.pairCustomerId]) {
        if (!cid) continue;
        const c = await getCustomer(cid).catch(() => null);
        if (c && (c.status === "trial" || c.status === "pending")) {
          await updateCustomer(cid, { status: "lost" }).catch((e) => console.error("[trial] 体験のみへの変更に失敗", e));
        }
      }
    }

    // 成約の瞬間は全員に知らせる（もともと成約だったものを編集しただけなら送らない）
    if (contracted === true && lesson.contracted !== true) {
      await notifyContracted({
        customerName: lesson.customerName,
        salesName:    lesson.salesMemberName,
        trainerName:  lesson.trainerMemberName,
        byName:       member.name,
      });
    }

    await logActivity({ action: "report", entityType: "trial_lesson", entityId: id, summary: `体験の契約結果を記録: ${lesson.customerName}${contracted === true ? "（成約）" : ""}`, memberId: member.id, memberName: member.name });
    revalidatePath("/lessons/trial");
    revalidatePath("/master/customers");
  });
}

/**
 * 体験レッスンのステータスだけを切り替える。
 *
 * これまでは「契約結果を記録」したときだけ完了になったため、実施直後に
 * スケジュールから完了にできなかった。完了にならないと
 *  - 体験の売上が請求書・コミッションに乗らない
 *  - 追客のリマインド（結果が未入力のものを知らせる）も動かない
 * ため、通常レッスンや業務と同じようにその場で押せるようにする。
 *
 * 契約結果（成約・未成約）は触らない。完了にしただけなら未入力のままなので、
 * 数日後に追客のリマインドが届く。
 */
export async function setTrialLessonStatusAction(id: string, status: TrialLessonStatus): Promise<ActionResult> {
  return runAction(async () => {
    const [lesson, member] = await Promise.all([getTrialLesson(id), getCurrentMember()]);
    if (!member) throw new ActionError("ログインが必要です");
    if (!lesson) throw new ActionError("体験レッスンが見つかりません");
    const allowed = member.isAdmin
      || (!!lesson.trainerMemberId && lesson.trainerMemberId === member.id)
      || (!!lesson.salesMemberId   && lesson.salesMemberId   === member.id);
    if (!allowed) {
      throw new ActionError("変更できるのは担当トレーナー・担当営業または管理者のみです");
    }

    await updateTrialLesson(id, { status });
    const label = status === "completed" ? "完了" : status === "cancelled" ? "キャンセル" : "予定";
    await logActivity({
      action: "update", entityType: "trial_lesson", entityId: id,
      summary: `体験レッスンを${label}に変更: ${lesson.customerName}`,
      memberId: member.id, memberName: member.name,
    });
    revalidatePath("/lessons/trial");
    revalidatePath("/schedule");
    revalidatePath("/commissions");
  });
}

export async function deleteTrialLessonAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    await requireAdmin();
    await deleteTrialLesson(id);
    await logActivity({ action: "delete", entityType: "trial_lesson", entityId: id, summary: "体験レッスンを削除" });
    revalidatePath("/lessons/trial");
  });
}

/**
 * 体験の「次の人への引き継ぎ」を書く（2026-11-15〜）。通常レッスンの「記録」と同じ扱い。
 * 書けるのは 管理者・担当トレーナー・担当営業・予約を入れた人（全体の編集権限が無くても書ける）。
 */
export async function saveTrialHandoverNoteAction(id: string, note: string, who: "main" | "pair" = "main"): Promise<ActionResult> {
  return runAction(async () => {
    const [member, lesson] = await Promise.all([getCurrentMember(), getTrialLesson(id)]);
    if (!member) throw new ActionError("ログインが必要です");
    if (!lesson) throw new ActionError("体験レッスンが見つかりません");
    const allowed = member.isAdmin
      || [lesson.trainerMemberId, lesson.salesMemberId, lesson.createdById].some((x) => !!x && x === member.id);
    if (!allowed) throw new ActionError("引き継ぎを書けるのは、担当トレーナー・担当営業・予約を入れた人、管理者だけです");
    if (who === "pair" && !lesson.pairCustomerId) throw new ActionError("この体験には2人目が登録されていません");
    const r = await saveTrialHandoverNote(id, note.trim() || null, who);
    if (r === "missing") throw new ActionError(who === "pair"
      ? "データベースの準備がまだです（20261123000001_trial_pair_customer.sql を流してください）"
      : "データベースの準備がまだです（20261115000001_trial_handover_note.sql を流してください）");
    await logActivity({ action: "update", entityType: "trial_lesson", entityId: id, summary: `体験の引き継ぎを更新: ${lesson.customerName}` });
    revalidatePath("/lessons/trial");
    revalidatePath("/schedule");
    revalidatePath(`/schedule/${id}`);
  });
}

/**
 * 体験レッスンの「ご予約確定」メールを送る（2026-11-14〜）。
 * 文面は画面で組み立て・編集したものをそのまま送る（lib/trial-confirm-mail.ts）。
 * 送れるのは管理者・担当トレーナー・担当営業。送信元は店舗用のアカウント（info@fitstage.jp。lib/mailer.ts の store）。
 * 10分以内に同じ宛先へ送っていたら、二重送信を止めて確認を求める（force で送れる）。
 */
export async function sendTrialConfirmMailAction(
  id: string,
  mail: { to: string; subject: string; body: string },
  opts?: { force?: boolean },
): Promise<{ ok: true; to: string } | { ok: false; error: string; duplicate?: boolean }> {
  const [lesson, member] = await Promise.all([getTrialLesson(id), getCurrentMember()]);
  if (!member) return { ok: false, error: await localizeError("ログインが必要です") };
  if (!lesson) return { ok: false, error: await localizeError("体験レッスンが見つかりません") };
  const allowed = member.isAdmin
    || (!!lesson.trainerMemberId && lesson.trainerMemberId === member.id)
    || (!!lesson.salesMemberId && lesson.salesMemberId === member.id);
  if (!allowed) return { ok: false, error: await localizeError("送れるのは担当トレーナー・担当営業または管理者のみです") };

  const to = mail.to.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { ok: false, error: await localizeError("宛先のメールアドレスを確認してください") };
  if (!mail.subject.trim()) return { ok: false, error: await localizeError("件名が空です") };
  if (!mail.body.trim()) return { ok: false, error: await localizeError("本文が空です") };
  if (/（ここに場所を入れてください）/.test(mail.body)) return { ok: false, error: await localizeError("本文の「場所」がまだ空です") };
  if (!isMailConfigured("store")) return { ok: false, error: await localizeError("Gmail の送信設定がまだありません（Vercel に STORE_GMAIL_USER と STORE_GMAIL_APP_PASSWORD を入れてください）") };

  if (!opts?.force) {
    const last = (await getTrialConfirmMailSent())[id];
    if (last) {
      const minutes = Math.floor((Date.now() - new Date(last.at).getTime()) / 60000);
      if (minutes < 10) {
        return { ok: false, duplicate: true, error: await localizeError(`${minutes < 1 ? "ついさっき" : `${minutes}分前に`}このお客様へ確定メールを送っています。もう一度送りますか？`) };
      }
    }
  }

  // 「予約を確認しました」のリンクが本文に残っていれば、そこをボタンにしたHTML版も付ける
  const confirmUrl = trialConfirmUrl(lesson.id, lesson.scheduledAt);
  const html = confirmUrl && mail.body.includes(confirmUrl) ? confirmMailHtml(mail.body, confirmUrl) : undefined;
  const sent = await sendMail({ to, subject: mail.subject.trim(), text: mail.body, html, account: "store" });
  if (!sent.ok) return sent;
  await logActivity({
    action: "create", entityType: TRIAL_CONFIRM_MAIL_ENTITY, entityId: id,
    summary: `体験の確定メールを送信: ${lesson.customerName} → ${to}`,
    memberId: member.id, memberName: member.name,
  });
  revalidatePath("/lessons/trial");
  return { ok: true, to };
}

/**
 * 確定メールの「ひとこと」の下書きを作る（申込内容に合わせて。2026-11-14〜）。
 * 画面を開いたときに自動で呼ばれ、結果は編集できる欄に入るだけ（送信はしない）。
 */
export async function suggestTrialPersonalNoteAction(id: string, lang: "ja" | "en" = "ja"): Promise<{ ok: true; text: string; by: "ai" | "template" } | { ok: false; error: string }> {
  const [lesson, member] = await Promise.all([getTrialLesson(id), getCurrentMember()]);
  if (!member) return { ok: false, error: await localizeError("ログインが必要です") };
  if (!lesson) return { ok: false, error: await localizeError("体験レッスンが見つかりません") };
  const items = parseTrialNote(lesson.note).items;
  const get = (l: string) => items.find((x) => x.label === l)?.value;
  const r = await writePersonalNote({
    goals: get("お悩み・目的"),
    wish: get("詳しい内容・ご要望"),
    habit: get("運動習慣"),
    parking: get("駐車場"),
    people: get("利用人数"),
    trainer: lesson.trainerMemberName ?? undefined,
  }, lang === "en" ? "en" : "ja");
  return { ok: true, ...r };
}

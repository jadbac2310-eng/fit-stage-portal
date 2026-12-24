"use server";

import { revalidatePath } from "next/cache";
import { getConsentRecord, linkConsentRecordToCustomer, deleteConsentRecord } from "@/lib/consent-records";
import { addCustomer, getCustomer, updateCustomer } from "@/lib/customers";
import { addTrialLesson, getTrialLesson, updateTrialLesson } from "@/lib/trial-lessons";
import { getStores } from "@/lib/stores";
import type { DeliveryMode } from "@/lib/lessons-types";
import { requireReception, getCurrentMember } from "@/lib/members";
import { logActivity } from "@/lib/activity-logs";
import { notifyLessonAdded, notifyOwnerCustomerCreated } from "@/lib/lesson-notify";
import { runAction, ActionError, type ActionResult } from "@/lib/run-action";

/** 画面の日時（日本時間の「2026-12-04T17:30」）を ISO にする */
function jstLocalToISO(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null;
  const d = new Date(`${value.slice(0, 16)}:00+09:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** 日本時間で「11/30 16:20」の形にする（備考に残す用） */
function jstShort(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/**
 * 同意ボタンで届いた記録から、顧客と体験レッスン（出張）を作る。スタッフ全員が使える（2026-12-05 から。前は管理者だけ）
 * （2026-11-30 尚樹「それ送ってもらったら、そこから体験レッスン簡単に登録できる？」）。
 *
 * 同意ボタンは顧客・体験を作らない（LINE で日程まで決まっている方に送るもので、日時を聞かないため）。
 * 届いたお名前・電話番号をもとに、ここで日時と担当を足して登録する。
 * 作るもの：顧客（体験の状態）→ 体験レッスン（実施形態は出張）→ 同意の記録をその顧客につなぐ。
 * HPのフォームから届いたときと同じ関数（addCustomer・addTrialLesson）を使う。
 */
export async function createTrialFromConsentAction(
  recordId: string,
  input: { scheduledAt: string; trainerMemberId?: string; people?: string; location?: string; mode?: string; email?: string },
): Promise<ActionResult> {
  return runAction(async () => {
    // 2026-12-05 からスタッフ全員が登録できる（尚樹「皆が体験を入れられるように」）。金額はここでは決めない（体験の決まった料金のまま）
    const me = await getCurrentMember();
    if (!me) throw new ActionError("ログインし直してください");

    const record = await getConsentRecord(recordId);
    if (!record) throw new ActionError("同意の記録が見つかりません");
    if (!record.form.includes("同意ボタン")) throw new ActionError("この記録は、フォームから届いたものです（顧客・体験は送信のときにできています）");
    if (record.customerId) throw new ActionError("この記録は、もう顧客とつながっています（体験レッスンの画面で確かめてください）");

    const iso = jstLocalToISO((input.scheduledAt ?? "").trim());
    if (!iso) throw new ActionError("日時を入れてください");

    // 一覧のお名前は「受ける方（ご記入：書いた方）」の形のことがある。顧客の名前には受ける方だけを使う。
    const m = record.fullName.match(/^(.*?)（ご記入：(.+)）$/);
    const fullName = (m ? m[1] : record.fullName).trim();
    const signer = m ? m[2].trim() : "";
    if (!fullName) throw new ActionError("お名前が空です");

    const people = input.people === "2名" ? "2名" : "1名";

    // 実施形態：出張（既定）／店舗（店舗マスタのどれか）／オンライン（2026-12-14 尚樹「出張しか登録できひん。不便」）
    const modeRaw = (input.mode ?? "onsite").trim();
    let store: { id: string; name: string; fee: number } | null = null;
    if (modeRaw.startsWith("store:")) {
      const id = modeRaw.slice("store:".length);
      store = (await getStores()).find((s) => s.id === id) ?? null;
      if (!store) throw new ActionError("店舗が見つかりません。画面を読み込み直してください");
    }
    const deliveryMode: DeliveryMode = store ? "store" : modeRaw === "online" ? "online" : "onsite";
    // 店舗なら場所は店舗名。出張・オンラインは書いてもらった場所
    const location = store ? store.name : (input.location ?? "").trim().slice(0, 200);

    // メールは任意（同意ボタンはメールを聞かない。確定メールを送るときにここで入れる）
    const emailIn = (input.email ?? "").trim();
    if (emailIn && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailIn)) throw new ActionError("メールアドレスの形が正しくありません");
    const email = emailIn || record.email || undefined;

    const customer = await addCustomer({
      email,
      fullName,
      phoneNumber: record.phoneNumber,
      // 同意ボタンで届いた生年月日（2026-12-19〜。前の記録には無い）
      dateOfBirth: record.dateOfBirth,
      status: "trial",
      customerType: "individual",
      agreedToTerms: false,
    });

    // 備考は、HPのフォームから届いたときと同じ「見出し: 中身」の形（体験の画面がこの形で読む）。
    // 「利用人数: 2名」は、出張の体験料金（2名 13,500円）の見分けに使われる。
    const note = [
      `利用人数: ${people}`,
      !store && location ? `場所: ${location}` : null,
      `確認事項: 同意済み（同意ボタン・${jstShort(record.agreedAt)}）`,
      signer ? `ご記入者: ${signer}` : null,
      // カウンセリングシート（2026-12-24〜）の中身。体験の画面と引き継ぎの箱に、目的・運動習慣などとして出る
      record.counseling?.trim() || null,
      record.counseling?.trim() ? "経路: カウンセリングシート" : "経路: 確認事項の同意ボタン",
    ].filter(Boolean).join("\n");

    const trial = await addTrialLesson({
      customerId: customer.id,
      scheduledAt: iso,
      trainerMemberId: (input.trainerMemberId ?? "").trim() || undefined,
      location: location || undefined,
      deliveryMode,
      storeId: store?.id ?? null,
      // 画面で店舗を選んだときと同じく、店舗の利用料はマスタの金額
      storeFee: store ? store.fee : null,
      note,
    });

    // つなぐのに失敗しても、顧客と体験はできているので止めない（一覧に「登録」のボタンが残るだけ）
    await linkConsentRecordToCustomer(recordId, customer.id)
      .catch((e) => console.error("[consents] 同意の記録を顧客につなげません", e));

    await logActivity({
      action: "create", entityType: "trial_lesson", entityId: trial.id,
      summary: `体験レッスンを追加（同意の記録から）: ${fullName}`,
    });

    // 顧客ができたことをオーナーへ（オーナー本人が登録したときは送らない）
    await notifyOwnerCustomerCreated({ customerName: fullName, by: me, via: "同意の記録の「体験レッスンを登録」" });

    const member = me;
    if (member) {
      await notifyLessonAdded(member, "体験レッスン", [{
        customerName: trial.customerName,
        scheduledAt:  trial.scheduledAt,
        course:       trial.course,
        trainerName:  trial.trainerMemberName,
        location:     trial.location,
      }]).catch((e) => console.error("[consents] 体験の登録の知らせに失敗", e));
    }

    revalidatePath("/master/consents");
    revalidatePath("/lessons/trial");
  });
}

/**
 * 同意ボタンで届いた記録を、もう登録してある体験（とその顧客）につなぐ（2026-12-22 尚樹「この場合うまく紐づかん」）。
 * LINE で受けて、先に表示名（例「naru」）で顧客と体験を作ったあとに、本名で同意が届いたときに使う。
 * 新しい顧客は作らない。つなぐのは、体験の顧客（2名の体験なら、選んだほう）。
 * - 同意の記録 → その顧客につなぐ（同意が届いていない体験の知らせからも外れる）
 * - 顧客の電話・メール・生年月日が空なら、届いた内容を入れる（入っている値は書きかえない）
 * - 「名前を直す」を選んだときだけ、顧客の名前を届いたお名前にする
 * - 体験の備考の最後に「確認事項: 同意済み（同意ボタン・日時・お名前）」を足す
 */
export async function linkConsentToTrialAction(
  recordId: string,
  input: { trialId: string; who?: "main" | "pair"; rename?: boolean },
): Promise<ActionResult> {
  return runAction(async () => {
    const me = await getCurrentMember();
    if (!me) throw new ActionError("ログインし直してください");

    const record = await getConsentRecord(recordId);
    if (!record) throw new ActionError("同意の記録が見つかりません");
    if (!record.form.includes("同意ボタン")) throw new ActionError("この記録は、フォームから届いたものです（顧客・体験は送信のときにできています）");
    if (record.customerId) throw new ActionError("この記録は、もう顧客とつながっています");

    const trial = await getTrialLesson((input.trialId ?? "").trim());
    if (!trial) throw new ActionError("体験が見つかりません。画面を読み込み直してください");
    const customerId = input.who === "pair" && trial.pairCustomerId ? trial.pairCustomerId : trial.customerId;
    const customer = await getCustomer(customerId);
    if (!customer) throw new ActionError("体験の顧客が見つかりません");

    const m = record.fullName.match(/^(.*?)（ご記入：(.+)）$/);
    const fullName = (m ? m[1] : record.fullName).trim();
    const signer = m ? m[2].trim() : "";

    const patch: Parameters<typeof updateCustomer>[1] = {};
    if (input.rename && fullName && fullName !== customer.fullName) patch.fullName = fullName;
    if (!customer.phoneNumber && record.phoneNumber) patch.phoneNumber = record.phoneNumber;
    if (!customer.email && record.email) patch.email = record.email;
    if (!customer.dateOfBirth && record.dateOfBirth) patch.dateOfBirth = record.dateOfBirth;
    if (Object.keys(patch).length > 0) await updateCustomer(customerId, patch);

    await linkConsentRecordToCustomer(recordId, customerId);

    const line = `確認事項: 同意済み（同意ボタン・${jstShort(record.agreedAt)}・${fullName}${signer ? `／ご記入：${signer}` : ""}）`;
    const note = (trial.note ?? "").trim();
    // カウンセリングシート（2026-12-24〜）の中身も、まだ体験の備考に無い行だけ足す
    const extra = [
      ...(record.counseling ?? "").split("\n").map((l) => l.trim()).filter((l) => l && !note.split("\n").some((n) => n.trim() === l)),
      note.includes(line) ? null : line,
    ].filter(Boolean).join("\n");
    if (extra) {
      await updateTrialLesson(trial.id, { note: note ? `${note}\n${extra}` : extra })
        .catch((e) => console.error("[consents] 体験の備考に同意を書けません", e));
    }

    await logActivity({
      action: "update", entityType: "trial_lesson", entityId: trial.id,
      summary: `同意の記録を体験につないだ: ${customer.fullName}${patch.fullName ? ` → ${patch.fullName}` : ""}`,
    });

    revalidatePath("/master/consents");
    revalidatePath("/lessons/trial");
    revalidatePath("/customers");
  });
}

/**
 * 同意の記録を1件消す（管理者だけ）。試しで送った記録を一覧から外すためのもの。
 * 消えるのは記録だけで、顧客・体験レッスン・入会申込書は消さない。誰の記録を消したかは操作の履歴に残す。
 */
export async function deleteConsentRecordAction(recordId: string): Promise<ActionResult> {
  return runAction(async () => {
    await requireReception(); // 管理者と受付の担当（サム・野口）
    const record = await getConsentRecord(recordId);
    if (!record) throw new ActionError("同意の記録が見つかりません（もう消されているかもしれません）");
    await deleteConsentRecord(recordId);
    await logActivity({
      action: "delete", entityType: "consent_record", entityId: recordId,
      summary: `同意の記録を削除: ${record.fullName}（${record.form}）`,
    });
    revalidatePath("/master/consents");
  });
}

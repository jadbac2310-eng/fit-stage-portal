import { NextRequest, NextResponse } from "next/server";
import { getMembers } from "@/lib/members";
import { pushLineMessage } from "@/lib/line";
import { canNotifyByLine } from "@/lib/line-notify";
import { addConsentRecord, getConsentRecord } from "@/lib/consent-records";
import { findAutoLinkTrial, linkConsentToTrial } from "@/lib/consent-autolink";
import { logActivity } from "@/lib/activity-logs";
import { loginLink } from "@/lib/line-login";

/** 日本時間で「1/5(火) 18:30」 */
function jstWhen(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${"日月火水木金土"[d.getUTCDay()]}) ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/**
 * HPの確認事項のページ（/consent/?agree=1・/en/consent/?agree=1）の「同意する」ボタンを受け取る。
 *
 * 2026-11-30 尚樹「同意ボタンいれたらあかんの？」。
 * LINE・WhatsApp で日程も健康状態も聞き終わっているお客様に、フォームをもう一度書いてもらうのは重複が多い。
 * そういう方には確認事項のリンクだけを送り、お名前・電話番号・メールアドレスを書いて「同意する」を押してもらう
 * （メールアドレス・生年月日は 2026-12-19〜。尚樹「同意書に名前だけじゃなくてメールアドレスで連絡を入れるようにしておいて」）。
 *
 * ここでやるのは ①同意の記録（consent_records）に1件残す ②LINEに知らせる（管理者と、リンクを送った担当。2026-12-05）の2つだけ。
 * **顧客・体験は作らない**（体験予約・初回フォームの受け口 reserve-webhook とは別物）。
 * 顧客と体験は、「同意の記録」の画面の「体験レッスンを登録」から作る（通知にその画面へのリンクを付ける）。
 *
 * 呼び出し元は fit-stage サイトの Vercel Function（api/consent.js）。合言葉はほかの受け口と同じ。
 *
 * 2026-12-24〜 HPのカウンセリングシート（/counseling/・/en/counseling/。確認事項への同意込み）もここに届く
 * （尚樹「日時は確定してるけど、目的とかを聞くフォームがない」）。そのときは `counseling`（「見出し: 中身」の行）と
 * 持病の申告（health_answer・health_detail）も付いてくる。フォームの名前は「カウンセリングシート（同意ボタン）」で、
 * 同意ボタンと同じく「体験レッスンを登録」「もうある体験につなぐ」が使え、そのとき中身が体験の備考に入る。
 */

export const runtime = "nodejs";

type Body = {
  full_name?: string;
  /** ご家族などが代わりに書いたときの、書いた方のお名前 */
  signer_name?: string;
  phone_number?: string;
  /** 2026-12-19〜。前のページから届いた分には無い */
  email?: string;
  /** レッスンを受ける方の生年月日（YYYY-MM-DD。2026-12-19〜） */
  date_of_birth?: string;
  consent_version?: string;
  consent_lang?: string;
  consent_form?: string;
  /** リンクを送ったスタッフの印（担当者 id の先頭8文字） */
  staff_code?: string;
  /** カウンセリングシートの中身（「見出し: 中身」を改行で。2026-12-24〜） */
  counseling?: string;
  /** 持病・ケガなどの申告（あり／なし）と中身（カウンセリングシートのとき） */
  health_answer?: string;
  health_detail?: string;
};

function clip(value: string | undefined, max: number): string {
  const s = (value ?? "").trim();
  return s.length > max ? s.slice(0, max) + "…" : s;
}

export async function POST(req: NextRequest) {
  const secret = (process.env.RESERVE_WEBHOOK_SECRET || process.env.CONSULTATION_WEBHOOK_SECRET || "").trim();
  if (!secret) {
    console.error("[consent-webhook] RESERVE_WEBHOOK_SECRET が未設定です");
    return NextResponse.json({ error: "Webhook secret is not configured" }, { status: 503 });
  }
  if ((req.headers.get("x-webhook-secret") ?? "").trim() !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const fullName = clip(body.full_name, 100);
  if (!fullName) {
    return NextResponse.json({ error: "full_name is required" }, { status: 400 });
  }
  const signer = clip(body.signer_name, 100);
  const phone = clip(body.phone_number, 50);
  // 形の合わないものは残さない（「体験レッスンを登録」でそのまま顧客のメールになるため）
  const emailRaw = clip(body.email, 200).toLowerCase();
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw) ? emailRaw : "";
  // 生年月日は YYYY-MM-DD で、1900年から今日までの日付だけ残す
  const dobRaw = clip(body.date_of_birth, 10);
  // 2月30日のような、ない日付ははじく（日付に直して同じ文字に戻るか）。はじいた分は空のまま記録する
  const dobDate = new Date(`${dobRaw}T00:00:00Z`);
  const dobOk = /^\d{4}-\d{2}-\d{2}$/.test(dobRaw) && !Number.isNaN(dobDate.getTime())
    && dobDate.toISOString().slice(0, 10) === dobRaw
    && dobRaw >= "1900-01-01" && dobRaw <= new Date().toISOString().slice(0, 10);
  const dateOfBirth = dobOk ? dobRaw : "";
  const version = clip(body.consent_version, 40);
  const form = clip(body.consent_form, 60) || "確認事項のページ（同意ボタン）";
  const lang = clip(body.consent_lang, 10);
  // リンクを送ったスタッフの印（担当者 id の先頭8文字。ポータルの「お客様に送る」が付ける）
  const staffCode = clip(body.staff_code, 16).toLowerCase().replace(/[^a-z0-9]/g, "");
  // カウンセリングシートの中身。1行ずつ「見出し: 中身」の形だけ残す（体験の備考と同じ形。見出しは20字まで）
  const counseling = (body.counseling ?? "").toString().split("\n")
    .map((l) => l.trim().replace(/\s+/g, " ").slice(0, 600))
    .filter((l) => /^[^:：]{1,20}[:：]\s*\S/.test(l))
    .slice(0, 20)
    .join("\n");
  const healthAnswerRaw = clip(body.health_answer, 10);
  const healthAnswer = healthAnswerRaw === "あり" || healthAnswerRaw === "なし" ? healthAnswerRaw : "";
  const healthDetail = healthAnswer === "あり" ? clip(body.health_detail, 1000) : "";
  const isSheet = counseling !== "";

  // 一覧の「お名前」には、受ける方の名前を出す。代わりに書いた方がいれば、かっこで添える（表の列は増やさない）。
  // 空白の有無だけが違う同じ名前（自動入力などで本人の名前が両方に入ったとき）は、代わりの記入とは見ない。
  const squash = (v: string) => v.replace(/[\s\u3000]/g, "");
  const byProxy = signer !== "" && squash(signer) !== squash(fullName);
  const nameForRecord = byProxy ? `${fullName}（ご記入：${signer}）` : fullName;

  // 記録に失敗したら 500 を返す（HPはメールが届いていれば、お客様には受付済みと出す）。
  let recordId = "";
  try {
    recordId = await addConsentRecord({
      fullName: nameForRecord,
      phoneNumber: phone || undefined,
      email: email || undefined,
      dateOfBirth: dateOfBirth || undefined,
      form,
      language: lang || undefined,
      consentVersion: version || undefined,
      healthAnswer: healthAnswer || undefined,
      healthDetail: healthDetail || undefined,
      counseling: counseling || undefined,
    });
  } catch (e) {
    console.error("[consent-webhook] 同意の記録を残せません", e);
    return NextResponse.json({ error: "failed to record" }, { status: 500 });
  }

  // 電話番号かメールが同じ人の体験がちょうど1件あれば、自動でつなぐ（2026-12-24 尚樹「入力してもらってからの流れがやりにくい」）。
  // 名前だけ同じ人にはつながない。つなげなくても受け付けは止めない（同意の記録の画面でつなぐ）。
  let auto: { trialId: string; when: string; trainer: string; customerName: string } | null = null;
  if (recordId && form.includes("同意ボタン")) {
    try {
      const record = await getConsentRecord(recordId);
      const found = record ? await findAutoLinkTrial(record) : null;
      if (record && found) {
        const r = await linkConsentToTrial(record, found.trial, found.who, false);
        auto = { trialId: found.trial.id, when: jstWhen(found.trial.scheduledAt), trainer: found.trial.trainerMemberName ?? "", customerName: r.after };
        await logActivity({
          action: "update", entityType: "trial_lesson", entityId: found.trial.id,
          summary: `同意の記録を体験に自動でつないだ: ${r.after}`,
          memberName: "HPのフォーム（自動）",
        }).catch(() => {});
      }
    } catch (e) {
      console.error("[consent-webhook] 体験に自動でつなげません", e);
    }
  }

  if ((process.env.LINE_NOTIFY_CONSENT ?? "").trim().toLowerCase() === "off") {
    return NextResponse.json({ success: true, notified: 0, skipped: "off" });
  }

  try {
    const members = await getMembers();
    // 宛先は「管理者」と「このリンクを送った担当」だけ（2026-12-05 尚樹「同意は担当だけでいいな」。同じ日の昼は全員に送っていた）。
    // 担当は、リンクに付いた印（担当者 id の先頭8文字）で探す。印の無い古いリンク・HPから直接は、管理者だけ。
    // 担当への文には電話番号を入れない（ポータルの「同意の記録」で見られる）。止めたいときは LINE_NOTIFY_CONSENT=off。
    const sender = staffCode.length >= 6
      ? members.find((m) => m.id.replace(/[^a-z0-9]/gi, "").toLowerCase().startsWith(staffCode))
      : undefined;
    // 2026-12-18〜 担当者マスタで「お客さまの通知」にした人（野口）にも届く
    // お客さまの担当は言語で分ける（2026-12-19 尚樹「外人の通知はサムに、日本人の通知はあいみに」）：英語のページ＝notifyCustomerEn（サム）、日本語＝notifyCustomer（野口）
    const handles = (m: (typeof members)[number]) => (lang === "en" ? m.notifyCustomerEn : m.notifyCustomer);
    const targets = members.filter((m) => canNotifyByLine(m) && (m.isAdmin || m.id === sender?.id || handles(m)));
    if (targets.length === 0) {
      return NextResponse.json({ success: true, notified: 0 });
    }
    // 2026-12-02 尚樹OK：前は「顧客・体験は作っていません（手で登録してください）」。
    // 11/30 に「体験レッスンを登録」のボタンを作ったので、その画面へ行けるようにした。
    // カウンセリングシートの中身は、管理者・お客さまの担当への文にそのまま並べる（担当への文は見出しだけ）
    const autoLines = auto
      ? ["", `🔗 ${auto.customerName} 様の ${auto.when} の体験${auto.trainer ? `（担当 ${auto.trainer}）` : ""}に自動でつなぎました（電話番号かメールが同じ）。${isSheet ? "中身は体験の備考に入っています。" : ""}もうボタンを押さなくて大丈夫です。`]
      : [];
    const sheetLines = isSheet ? ["", "■ カウンセリングシート", ...counseling.split("\n")] : [];
    const text = [
      isSheet ? "📝 カウンセリングシートが届きました（確認事項への同意込み）" : "✅ 確認事項への同意が届きました",
      `お名前: ${fullName}`,
      dateOfBirth ? `生年月日: ${dateOfBirth}` : null,
      byProxy ? `ご記入者: ${signer}` : null,
      phone ? `電話: ${phone}` : null,
      email ? `メール: ${email}` : null,
      version ? `確認事項の版: ${version}` : null,
      lang === "en" ? "ページ: 英語" : null,
      ...autoLines,
      ...sheetLines,
      "",
      auto ? null : isSheet
        ? "※ 体験がもう登録してあれば、ポータルの「同意の記録」で、その体験につないでください（中身が体験の備考に入ります）。まだなら「体験レッスンを登録」から。"
        : "※ 顧客・体験はまだできていません。ポータルの「同意の記録」の「体験レッスンを登録」から登録できます。",
    ].filter((l) => l !== null).join("\n");
    const staffText = [
      isSheet ? "📝 カウンセリングシートが届きました（同意込み）" : "✅ 確認事項への同意が届きました（体験レッスンを登録できます）",
      `お名前: ${fullName}`,
      byProxy ? `ご記入者: ${signer}` : null,
      lang === "en" ? "ページ: 英語" : null,
      ...autoLines,
      "",
      auto ? null : isSheet
        ? "あなたが送ったカウンセリングシートです。ポータルの「同意の記録」で、もう登録してある体験につなぐか、「体験レッスンを登録」で日時と担当を入れてください。"
        : "あなたが送ったリンクからの同意です。ポータルの「同意の記録」の「体験レッスンを登録」で、日時と担当を入れてください。",
    ].filter((l) => l !== null).join("\n");
    // リンクは、その記録（つないだときは、その体験）をそのまま開く
    const linkLabel = auto ? "▶ 体験を見る" : isSheet ? "▶ このシートを開く（体験を登録・つなぐ）" : "▶ この同意を開く（体験を登録・つなぐ）";
    const linkPath = auto ? `/schedule/${auto.trialId}` : `/master/consents?r=${recordId}`;
    const results = await Promise.all(targets.map((m) =>
      pushLineMessage(m.lineUserId!, `${m.isAdmin || handles(m) ? text : staffText}\n\n${linkLabel}\n${loginLink(m, linkPath)}`)));
    return NextResponse.json({ success: true, notified: results.filter((r) => r.ok).length });
  } catch (e) {
    console.error("[consent-webhook] LINE通知に失敗", e);
    return NextResponse.json({ success: true, notified: 0 });
  }
}

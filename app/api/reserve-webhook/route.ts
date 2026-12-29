import { NextRequest, NextResponse } from "next/server";
import { addConsentRecord, hasConsent } from "@/lib/consent-records";
import { addCustomer } from "@/lib/customers";
import { addTrialLesson } from "@/lib/trial-lessons";
import { getStores } from "@/lib/stores";
import { getMembers } from "@/lib/members";
import { pushLineMessage } from "@/lib/line";
import { portalUrl, hpNotifyTargets, withNominatedTrainer, japaneseFormLang, BOTH_LANG_NOTE } from "@/lib/line-notify";
import { channelLabel } from "@/lib/acquisition-channel";
import { matchStoreByName, matchMemberByName } from "@/lib/reserve-match";

/**
 * HPの体験予約フォーム（/store/reserve/）からの申込を受け取る。
 *
 * 呼び出し元は fit-stage サイトの Vercel Function（api/reserve.js）で、
 * ブラウザからは直接呼ばれない（秘密キーをHTMLに置かずに済むため）。
 *
 * 受け取ったら
 *   1. 顧客を作成（status=trial）
 *   2. 体験レッスンを下書き作成（希望店舗・希望日時を反映）
 *   3. 管理者へLINEで通知
 * を行う。1でこけたら失敗、2・3でこけても申込自体は成功として返す
 * （HP側は通知メールが別経路で飛んでいるため、ここで落として再送させない）。
 */

export const runtime = "nodejs";

type Body = {
  full_name?: string;
  /** 年齢（2026-11-10 追加）。HP側で半角数字だけにしてある（例 "35"） */
  age?: string;
  /** 性別：女性／男性／回答しない */
  gender?: string;
  email?: string;
  phone_number?: string;
  store_name?: string;
  preferred_at_1?: string;   // "2026-10-03T10:00"（日本時間の壁時計）
  preferred_at_2?: string;
  schedule_note?: string;    // 「22日の午後なら可」などの補足
  people?: string;
  trainer?: string;
  parking?: string;
  goals?: string;            // 複数選択。HP側で「、」つなぎにしてある
  habit?: string;
  goal?: string;
  /** どこから来た人か。HPの entry.js が覚えた「最初に外から来たとき」の参照元ホスト・最初のページ・UTM */
  source_referrer?: string;
  source_landing?: string;
  source_utm?: string;
  /**
   * ここから下は「初回の前のご記入フォーム」（HPの /en/first-session/、2026-11-18〜）から来る項目。
   * WhatsApp・LINE で日程が決まった出張のお客様に、こちらからリンクを送って書いてもらう。
   * 店舗の体験予約フォームからは来ない（来なければ今までどおり）。
   */
  /** 実施形態。"onsite"（出張）のときだけ見る。それ以外・未指定は今までどおり「店舗」 */
  delivery_mode?: string;
  /** 場所（「ご自宅：〇〇」「ホテル：〇〇」など。出張のときの体験の「場所」に入る） */
  place?: string;
  /** 持病・痛み・医師からの運動制限（事故防止のため必ず読む） */
  health?: string;
  /** どのフォームから来たか（通知と備考の「経路」に出す。例：「英語の初回フォーム」） */
  form_label?: string;
  /**
   * 確認事項（HPの /consent/・/en/consent/）への同意（2026-11-30〜）。
   * consent_agreed が入っていれば、同意の記録（consent_records）に1件残す。
   */
  consent_agreed?: string;
  consent_version?: string;   // 確認事項の版（制定日・改定日）
  consent_form?: string;      // どのフォームか（体験予約／英語の初回フォーム）
  consent_lang?: string;      // 'ja'／'en'
  health_answer?: string;     // 持病・ケガなどの申告（あり／なし）
  health_detail?: string;     // 申告の中身
  /** 英語の体験予約フォーム（HPの /en/reserve/、2026-12-19〜）から来たときだけ "en" */
  lang?: string;
};

/** 日本時間の今日（YYYY-MM-DD） */
function jstToday(): string {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}


/** datetime-local の値（日本時間）を UTC の ISO 文字列にする */
function jstLocalToISO(value?: string): string | null {
  if (!value) return null;
  const d = new Date(`${value.length === 16 ? value : value.slice(0, 16)}:00+09:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** 日本時間で「10/3(金) 10:00」の形にする（通知と備考の表示用） */
function jstLabel(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  const wd = ["日", "月", "火", "水", "木", "金", "土"][d.getUTCDay()];
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${wd}) ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** 年齢を「35歳」の形にする。数字以外が来たらそのまま出す */
function ageLabel(age?: string): string | undefined {
  const v = age?.trim();
  if (!v) return undefined;
  return /^[0-9]{1,3}$/.test(v) ? `${v}歳` : v;
}

/**
 * 備考は「ラベル: 値」を1行ずつ並べる。
 * ポータルの体験レッスン画面がこの形を項目リストとして表示するため、形式を合わせる。
 */
function buildNote(b: Body, secondISO: string | null): string {
  const lines: [string, string | undefined][] = [
    ["希望店舗", b.store_name],
    ["希望日時（第2希望）", secondISO ? jstLabel(secondISO) : undefined],
    ["日時の補足", b.schedule_note],
    ["利用人数", b.people],
    ["年齢", ageLabel(b.age)],
    ["性別", b.gender],
    ["希望トレーナー", b.trainer],
    ["駐車場", b.parking],
    ["場所", b.place],
    ["お悩み・目的", b.goals],
    ["運動習慣", b.habit],
    ["持病・痛み・運動の制限", b.health],
    ["フォーム", b.lang === "en" ? "英語の体験予約フォーム" : undefined],
    ["詳しい内容・ご要望", b.goal],
    // こちらから送ったフォームに書いてもらった分は、どのフォームかを経路に出す（HPで見つけた人と分けて数えるため）
    ["経路", b.form_label?.trim() ? b.form_label : channelLabel(b)],
  ];
  return lines
    .filter(([, v]) => v && v.trim())
    .map(([k, v]) => `${k}: ${v!.trim().replace(/\s*\n\s*/g, " ")}`)
    .join("\n");
}

/** 予約が入ったことを管理者のLINEへ通知する（失敗しても申込は成功扱い） */
async function notifyAdmins(customerName: string, storeName: string | undefined, firstISO: string | null, extra?: { formLabel?: string; place?: string; people?: string; lang?: "ja" | "en" | "both"; trainerLabel?: string; nominatedId?: string | null }) {
  if ((process.env.LINE_NOTIFY_RESERVATION ?? "").trim().toLowerCase() === "off") return;
  try {
    const members = await getMembers();
    // 既定は管理者全員（RESERVE_NOTIFY_MEMBER_IDS で明示も可）＋担当者マスタで「お客さまの通知」にした人（野口）
    const lang = extra?.lang ?? "ja";
    // お客様が指名したトレーナーにも送る（2026-12-29〜。日本語のフォームでサムが指名されても、サムに届いていなかった）
    const targets = withNominatedTrainer(hpNotifyTargets(members, "customer", "RESERVE_NOTIFY_MEMBER_IDS", lang), members, extra?.nominatedId);
    if (targets.length === 0) return;

    const base = [
      extra?.formLabel ? `📝 ${extra.formLabel}の記入が届きました` : lang === "en" ? "🔔 体験レッスンの申込が入りました（英語のフォーム）" : "🔔 体験レッスンの申込が入りました",
      `お名前: ${customerName}`,
      storeName ? `希望店舗: ${storeName}` : null,
      extra?.place ? `場所: ${extra.place}` : null,
      extra?.people ? `人数: ${extra.people}` : null,
      firstISO ? `${extra?.formLabel ? "日時" : "希望日時"}: ${jstLabel(firstISO)}` : null,
      extra?.trainerLabel ? `希望トレーナー: ${extra.trainerLabel}` : null,
    ].filter(Boolean);
    const tail = ["", portalUrl("/lessons/trial"), lang === "both" ? `\n${BOTH_LANG_NOTE}` : null].filter((v) => v !== null);
    const textFor = (id: string) =>
      [...base, id === extra?.nominatedId ? "※ あなたを指名した申込です。希望の日時に行けるかを確かめてください。" : null, ...tail]
        .filter((v) => v !== null)
        .join("\n");

    await Promise.all(targets.map((m) => pushLineMessage(m.lineUserId!, textFor(m.id))));
  } catch (e) {
    console.error("[reserve-webhook] LINE通知に失敗", e);
  }
}

export async function POST(req: NextRequest) {
  // 専用の合言葉を優先する。未設定なら既存のカウンセリング用と同じものを使う。
  // 別にしておくと、HP側と揃えるときに既存の連携を触らずに済む。
  // 前後の空白は落としてから比べる。設定画面に貼り付けるときに改行や空白が
  // 紛れ込むことがあり、見た目が同じなのに合わないという事故が起きるため。
  const secret = (process.env.RESERVE_WEBHOOK_SECRET || process.env.CONSULTATION_WEBHOOK_SECRET || "").trim();
  if (!secret) {
    // 合言葉が未設定。値が合わない場合と区別できるよう、別のコードで返す。
    console.error("[reserve-webhook] RESERVE_WEBHOOK_SECRET が未設定です");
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

  const fullName = body.full_name?.trim();
  const email = body.email?.trim();
  if (!fullName || !email) {
    return NextResponse.json({ error: "full_name and email are required" }, { status: 400 });
  }

  const english = body.lang === "en";
  let nominatedId: string | null = null;
  const firstISO = jstLocalToISO(body.preferred_at_1);
  const secondISO = jstLocalToISO(body.preferred_at_2);

  try {
    const customer = await addCustomer({
      email,
      fullName,
      phoneNumber: body.phone_number?.trim() || undefined,
      status: "trial",
      customerType: "individual",
      agreedToTerms: false,
      // 英語のフォームから来た新しいお客さまは、今日から英語の料金（出張の体験 1名 11,000円など）
      ...(english && { englishPriceFrom: jstToday() }),
    });

    // 体験レッスンの下書き作成。ここで失敗しても顧客登録は成功として返す。
    let trialCreated = false;
    try {
      // 希望店舗・希望トレーナーを、店舗マスタ・メンバーと名前で照合して先に入れておく（2026-11-14〜）。
      // 画面で店舗を選んだときと同じく、場所（店舗名）と店舗利用料（マスタの金額）も入れる。
      // 「迷っている・相談したい」「指名なし」や、名前が合わないときは空欄のまま（担当者があとで入れる・直す）。
      const [stores, members] = await Promise.all([getStores(), getMembers()]);
      const store = matchStoreByName(body.store_name, stores);
      // 店舗が選ばれていれば店舗を優先する（「出張」で来ていても、江坂店などで受けるなら店舗の体験）
      const onsite = !store && body.delivery_mode === "onsite";
      const trainer = matchMemberByName(body.trainer, members);
      nominatedId = trainer?.id ?? null;

      await addTrialLesson({
        customerId: customer.id,
        // 希望日時が取れないときは申込日時を仮で入れる（担当者が後で確定する）
        scheduledAt: firstISO ?? new Date().toISOString(),
        storeId: store?.id ?? null,
        // 店舗が決まっていれば店舗名。出張のフォームなら、書いてもらった場所をそのまま入れる
        location: store?.name ?? (onsite ? body.place?.trim() || undefined : undefined),
        storeFee: store ? store.fee : null,
        // 出張にしておくと、体験料金が出張の額（1名 9,900円・2名 13,500円）で計上される
        deliveryMode: onsite ? "onsite" : undefined,
        trainerMemberId: trainer?.id,
        note: buildNote(body, secondISO) || undefined,
      });
      trialCreated = true;
    } catch (e) {
      console.error("[reserve-webhook] 体験レッスンの作成に失敗", e);
    }

    // 確認事項への同意の記録（2026-11-30〜）。表がまだ無い・失敗しても、申し込みは止めない。
    if (hasConsent(body)) {
      await addConsentRecord({
        customerId: customer.id,
        fullName,
        email,
        phoneNumber: body.phone_number?.trim() || undefined,
        form: body.consent_form?.trim() || body.form_label?.trim() || "体験予約",
        language: body.consent_lang,
        consentVersion: body.consent_version,
        healthAnswer: body.health_answer,
        healthDetail: body.health_detail,
      }).catch((e) => console.error("[reserve-webhook] 同意の記録に失敗", e));
    }

    await notifyAdmins(fullName, body.store_name?.trim(), firstISO, {
      formLabel: body.form_label?.trim() || undefined,
      place: body.place?.trim() || undefined,
      people: body.form_label?.trim() ? body.people?.trim() || undefined : undefined,
      trainerLabel: body.trainer?.trim() || undefined,
      nominatedId,
      // お客様が書いた欄（お名前・ご要望・日程の補足・持病などの中身・場所）に日本語の字が1つも無ければ、両方の担当へ（2026-12-19〜）
      // 英語のフォームからは英語のお客さまの担当（サム）へ（2026-12-19〜）
      lang: english ? "en" : japaneseFormLang(fullName, body.goal, body.schedule_note, body.health_detail, body.place),
    });

    return NextResponse.json({ success: true, customer_id: customer.id, trial_created: trialCreated });
  } catch (e) {
    console.error("[reserve-webhook] 失敗", e);
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

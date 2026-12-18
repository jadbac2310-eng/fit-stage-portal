/**
 * 体験レッスンの「ご予約確定」メールの文面を組み立てる（2026-11-14 尚樹の依頼）。
 *
 * 体験予約の画面の「確定メール」ボタンから使う。名前・日時・店舗・担当トレーナーは
 * 予約の内容から自動で入り、送る前に画面で「ひとこと」を足したり本文を直したりできる。
 *
 * 店舗の住所・アクセス・LINE は HP（fitstage.jp）の表記と揃えている。
 * 料金・キャンセル規定を変えたら、HP の CLAUDE.md の「サイトの基本情報」とここを両方直す。
 */

/** メールの最後に出す差出人（代表） */
export const OWNER_NAME = "坂根尚樹";

export interface StoreInfo {
  key: "esaka" | "shonai" | "sone-shiroyama";
  name: string;        // 「FIT STAGE 江坂店」の「江坂店」
  address: string;
  access: string;
  url: string;
}

export const STORE_INFO: StoreInfo[] = [
  {
    key: "esaka",
    name: "江坂店",
    address: "〒564-0051 大阪府吹田市豊津町5-27 ドムス江坂Ⅱ-A",
    access: "地下鉄御堂筋線「江坂駅」より徒歩約6分",
    url: "https://www.fitstage.jp/store/esaka/",
  },
  {
    key: "shonai",
    name: "庄内店",
    address: "〒561-0821 大阪府豊中市日出町1丁目2-7 1F",
    access: "阪急宝塚線「庄内駅」より徒歩8分",
    url: "https://www.fitstage.jp/store/shonai/",
  },
  {
    key: "sone-shiroyama",
    name: "曽根城山店",
    address: "〒561-0803 大阪府豊中市城山町2丁目7-2 城山荘2F",
    access: "阪急宝塚線「服部天神駅」「曽根駅」より徒歩約10分",
    url: "https://www.fitstage.jp/store/sone-shiroyama/",
  },
];

/** 店舗パーソナル用の公式LINE（HPの /store/ 配下と同じ） */
export const STORE_LINE_URL = "https://lin.ee/XkPbVRr";
/** 出張パーソナル用の公式LINE（HPの /store/ 以外のページと同じ） */
export const ONSITE_LINE_URL = "https://lin.ee/TLD7W47";
export const FITSTAGE_TEL = "070-2397-1822";

/** 店舗名らしき文字列（店舗マスタの名前・申込の希望店舗）から店舗を選ぶ */
export function findStore(...names: (string | undefined | null)[]): StoreInfo | undefined {
  for (const n of names) {
    const s = (n ?? "").trim();
    if (!s) continue;
    if (s.includes("江坂")) return STORE_INFO[0];
    if (s.includes("庄内")) return STORE_INFO[1];
    if (s.includes("曽根") || s.includes("城山")) return STORE_INFO[2];
  }
  return undefined;
}

/** 「2026年11月27日（金）11:30〜12:30」（日本時間・60分） */
/**
 * 体験の店舗を決める。実施形態が「出張」で、予約に店舗が入っていないときは、店舗にしない
 * （2026-11-30。HPの体験予約フォームで出張も受けるようにした。場所に「吹田市・江坂駅の近く（自宅）」と
 * 書かれると、字だけ見て江坂店の住所・アクセスを確定メールに入れてしまうため）。
 */
export function storeForTrial(
  deliveryMode: string | undefined | null,
  masterName: string | undefined | null,
  ...others: (string | undefined | null)[]
): StoreInfo | undefined {
  if (deliveryMode === "onsite" && !(masterName ?? "").trim()) return undefined;
  return findStore(masterName, ...others);
}

export function jstSlotLabel(iso: string, minutes = 60): string {
  const start = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  const end = new Date(start.getTime() + minutes * 60 * 1000);
  const wd = ["日", "月", "火", "水", "木", "金", "土"][start.getUTCDay()];
  const hm = (d: Date) => `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  return `${start.getUTCFullYear()}年${start.getUTCMonth() + 1}月${start.getUTCDate()}日（${wd}）${hm(start)}〜${hm(end)}`;
}

/** 名前の「姓　名」の間の空白をそろえる（「川野　夢」→「川野 夢」） */
function tidyName(name: string): string {
  return name.trim().replace(/[\s　]+/g, " ");
}

/** 申込の「利用人数」から2名かどうか（ペア料金にするため） */
export function isPair(people?: string): boolean {
  // 「1名（25歳・女性）」の年齢の数字を拾わないよう、先頭の人数とペアの語だけを見る
  const p = (people ?? "").trim();
  return /^(2|２)\s*(名|人)|ペア|二人|2人|２人/.test(p);
}

export interface ConfirmMailInput {
  customerName: string;
  scheduledAt: string;          // ISO
  store?: StoreInfo;            // 店舗が分からないときは placeText を使う
  placeText?: string;
  trainerName?: string;
  pair?: boolean;
  /** 出張の体験料金（9,900円）でご案内するか（lib/commissions-types.ts の isOnsiteTrialPrice） */
  onsitePrice?: boolean;
  /** 英語で受ける出張の料金（1名 11,000円・2名 15,000円）でご案内するか（顧客の「英語の料金を使い始める日」以降。2026-12-18〜） */
  englishPrice?: boolean;
  /** 出張の体験か（こちらから伺う。持ち物の言い方と、下のLINEを出張用にする） */
  onsite?: boolean;
  /** お客様の申込内容に合わせた一言（空なら入れない） */
  personalNote?: string;
  /** 「予約を確認しました」ボタンのリンク（lib/trial-confirm-token.ts。無ければ確認のお願いの段落を入れない） */
  confirmUrl?: string;
}

/** 本文の中でボタンになる行（HTML版ではこの行と次のURLの行を1つのボタンにする） */
export const CONFIRM_BUTTON_LINE = "▶ 予約を確認しました（ここを押してください）";

export function buildConfirmMail(i: ConfirmMailInput): { subject: string; body: string } {
  const name = tidyName(i.customerName);
  const start = new Date(new Date(i.scheduledAt).getTime() + 9 * 3600 * 1000);
  const shortDate = `${start.getUTCMonth() + 1}/${start.getUTCDate()}`;
  const placeShort = i.store?.name ?? i.placeText?.trim() ?? "";
  const subject = `【FIT STAGE】体験レッスンのご予約確定のお知らせ（${shortDate}${placeShort ? ` ${placeShort}` : ""}）`;

  const place: string[] = i.store
    ? [
        `店舗：FIT STAGE ${i.store.name}`,
        `住所：${i.store.address}`,
        `アクセス：${i.store.access}`,
      ]
    : i.placeText?.trim()
      ? [`場所：${i.placeText.trim()}`]
      : ["場所：（ここに場所を入れてください）"];

  const lines: (string | null)[] = [
    `${name} 様`,
    "",
    "このたびは FIT STAGE の体験レッスンにお申し込みいただき、誠にありがとうございます。",
    "下記の内容でご予約が確定いたしましたので、ご案内いたします。",
    "",
    "■ ご予約内容",
    `日時：${jstSlotLabel(i.scheduledAt)}`,
    ...place,
    `内容：体験パーソナルトレーニング（60分・${i.pair ? "2名" : "1名"}）`,
    // 2026-12-06 尚樹「トレーニング60分と勘違いしたお客様がいた」→ 60分の中身を書く（HPの体験の書き方と同じ）
    "※60分は、カウンセリング（目標や体の状態の確認）とトレーニングを含めた時間です。",
    i.trainerName ? `担当トレーナー：${tidyName(i.trainerName)}` : null,
    "",
    ...(i.confirmUrl
      ? [
          "■ ご予約の確認のお願い",
          "ご予約内容に問題がなければ、下の「予約を確認しました」ボタンを押してください。",
          CONFIRM_BUTTON_LINE,
          i.confirmUrl,
          "※ボタンが押されていない方には、お電話にてご予約を確認させていただく場合がございます。",
          "",
        ]
      : []),
    "■ 体験料金",
    // 店舗：1名 6,600円／ペア 9,900円。出張：1名 9,900円／2名 13,500円（2026-11-18〜。HPの料金と同じにする）
    i.onsitePrice
      ? (i.englishPrice
          // 英語で受ける出張の体験（2026-12-18〜）：1名 11,000円／2名 15,000円
          ? (i.pair ? "15,000円（税込・2名合計）" : "11,000円（税込）")
          : (i.pair ? "13,500円（税込・2名合計）" : "9,900円（税込）"))
      : (i.pair ? "9,900円（税込・2名合計）" : "6,600円（税込）"),
    "お支払いは、現金・クレジットカード・PayPay がご利用いただけます。",
    "",
    "■ 持ち物",
    i.onsite ? "・動きやすい服装でお待ちください。" : "・動きやすい服装でお越しください。",
    i.onsite ? "・お飲み物（お水など）をご用意いただくと安心です。" : "・お飲み物（お水など）をお持ちいただくと安心です。",
    "",
    // ひとこと（お客様に合わせて毎回変える段落。AIの下書きを人が直す）。空のときだけ決まった一文
    // 2026-11-25 尚樹：ひとことと決まった文に同じ言い回しが2回ずつ出ていたので、どちらか一方だけにした
    i.personalNote?.trim()
      ? i.personalNote.trim()
      : i.onsite
        ? "当日は、普段の運動習慣や気になるところを伺いながら進めますので、どうぞ安心してお待ちください。"
        : "当日は、普段の運動習慣や気になるところを伺いながら進めますので、どうぞ気軽にお越しください。",
    "",
    "■ お時間の変更・お問い合わせ",
    "お時間の変更やお問い合わせは、下記のLINEにてお願いいたします。お電話でも承ります。",
    // キャンセル規定はHPと同じ言い方（2026-12-11 尚樹「キャンセル規定を統一」。店舗・出張とも）
    "前日21時までにご連絡いただければ、変更・キャンセルは無料です。それ以降のキャンセル・無断キャンセルは1回分の消化となります。",
    "",
    "当日お会いできることを楽しみにしております。",
    "",
    "――――――――――",
    `FIT STAGE${i.store ? ` ${i.store.name}` : ""}`,
    // 差出人は代表（2026-11-25 尚樹「メールの最後はトレーナーじゃなくて俺」）。担当トレーナーは「ご予約内容」に出ている
    `代表：${OWNER_NAME}`,
    `TEL：${FITSTAGE_TEL}`,
    `LINE：${i.onsite && !i.store ? ONSITE_LINE_URL : STORE_LINE_URL}`,
    `Web：${i.store?.url ?? "https://www.fitstage.jp/"}`,
    "――――――――――",
  ];
  return { subject, body: lines.filter((l): l is string => l !== null).join("\n") };
}

/**
 * 申込内容から「一言足したほうがよさそうな点」を拾う（画面に目印として出すだけ。本文には勝手に入れない）。
 * 駐車場・人数・日時の補足・ご要望など、定型文では答えられないもの。
 */
export function hintsFromApplication(items: { label: string; value: string }[], opts?: { onsitePrice?: boolean; englishPrice?: boolean }): string[] {
  const get = (l: string) => items.find((x) => x.label === l)?.value?.trim() ?? "";
  const hints: string[] = [];
  const parking = get("駐車場");
  if (parking && !/不要|使わない|なし|徒歩|電車/.test(parking)) hints.push(`駐車場：「${parking}」→ 停める場所の案内を一言`);
  const people = get("利用人数");
  if (isPair(people)) hints.push(`利用人数：「${people}」→ ${opts?.onsitePrice ? (opts?.englishPrice ? "2名の料金（15,000円・2名合計）" : "2名の料金（13,500円・2名合計）") : "ペア料金（9,900円・2名合計）"}で入れています。お連れ様のお名前があれば一言`);
  const note = get("日時の補足");
  if (note) hints.push(`日時の補足：「${note}」`);
  const wish = get("詳しい内容・ご要望");
  if (wish) hints.push(`ご要望：「${wish}」→ ひとことで触れているか確認`);
  const trainer = get("希望トレーナー");
  if (trainer && !/指名なし|なし|ない/.test(trainer)) hints.push(`希望トレーナー：「${trainer}」→ 担当が希望どおりか確認`);
  return hints;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * 本文（テキスト）からHTML版を作る。中身はテキストと同じで、
 * 「予約を確認しました」の行と次のURLの行だけを、押しやすいボタンにする。
 * テキスト版も一緒に送るので、HTMLを表示しないメールソフトでもURLを押せば同じ。
 */
export function confirmMailHtml(body: string, confirmUrl?: string): string {
  const lines = body.split("\n");
  const out: string[] = [];
  const linkify = (s: string) =>
    escapeHtml(s).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#17284b">${u}</a>`);
  for (let k = 0; k < lines.length; k++) {
    const line = lines[k];
    if (confirmUrl && line.trim() === CONFIRM_BUTTON_LINE && lines[k + 1]?.trim() === confirmUrl) {
      out.push(
        `<div style="margin:14px 0 10px"><a href="${escapeHtml(confirmUrl)}" ` +
        `style="display:inline-block;background:#17284b;color:#ffffff;text-decoration:none;font-weight:bold;` +
        `font-size:16px;padding:14px 28px;border-radius:6px;border-bottom:3px solid #C9A84C">予約を確認しました</a></div>`,
      );
      k++; // URL の行はボタンに含めた
      continue;
    }
    out.push(line === "" ? "<br>" : `${linkify(line)}<br>`);
  }
  return `<div style="font-family:-apple-system,'Hiragino Sans','Hiragino Kaku Gothic ProN',Meiryo,sans-serif;font-size:14px;line-height:1.8;color:#222">${out.join("\n")}</div>`;
}

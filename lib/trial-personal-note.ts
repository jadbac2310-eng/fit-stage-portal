import Anthropic from "@anthropic-ai/sdk";

/**
 * 体験の確定メールに入れる「ひとこと」を、お客様の申込内容に合わせて作る（2026-11-14 尚樹の依頼）。
 * 画面では下書きとして入るだけで、送る前に必ず人が読んで直せる。
 *
 * AI（Claude）で作文し、つながらない・断られたときは決まった言い回しで作る（作れなければ空）。
 * モデルは Vercel の環境変数 MAIL_NOTE_MODEL で切り替えられる（既定 claude-opus-5-5、短い文なので effort は low）。
 * 送るのは申込内容のうち一言に必要な項目だけ（名前・連絡先は送らない）。
 */

export interface NoteSource {
  goals?: string;      // お悩み・目的
  wish?: string;       // 詳しい内容・ご要望
  habit?: string;      // 運動習慣
  parking?: string;    // 駐車場
  people?: string;     // 利用人数
  trainer?: string;    // 担当トレーナーの名前（スタッフ。お客様の個人情報ではない）
}

const SYSTEM = `あなたはパーソナルトレーニングジム「FIT STAGE」のスタッフです。
体験レッスンの予約確定メールに入れる「ひとこと」を書きます。日時・場所・料金・持ち物・キャンセル規定はメールの別の欄に書いてあるので、繰り返さないでください。

書き方：
- 2〜3文・合計140字以内。担当トレーナーの名前があれば「当日は〇〇が担当いたします。」で始め、名字だけで呼ぶ（性別は書かない）。
- 続けて、お客様の申込内容（目的・ご要望・運動習慣）に触れて、どう進めるかを一言。最後は「どうぞ気軽にお越しください。」のような一文で終えてよい。
- 「当日お会いできるのを楽しみにしております」「ご不明な点は〜」のような締めのあいさつは書かない（メールの最後に別にある）。
- 丁寧な標準語。ただし堅すぎない。絵文字・記号の飾りは使わない。
- 「必ず痩せる」「〇kg落とせる」のような結果の約束、医療的な効果、「施術」「治療」という言葉は使わない。
- 店舗の設備（駐車場・駐輪場・更衣室など）があるとは書かない。車や自転車で来られる場合は「駐車・駐輪について気になる点があれば、お気軽にご連絡ください」の趣旨を短く添えてよい。
- ご要望が空なら、目的に触れた一般的な一言にする。
- 出力は「ひとこと」の文だけ。前置き・かぎかっこ・説明は付けない。`;

const SYSTEM_EN = `You are a staff member at FIT STAGE, a personal training company in Japan.
You write the short personal line for a trial-session confirmation email to an English-speaking client. The date, place, fee, what to bring and the cancellation policy are elsewhere in the email, so do not repeat them.

How to write:
- 2 to 3 sentences, 60 words at most, in natural, friendly English. Not stiff.
- If a trainer's name is given, start with "Your session will be with ___." using the name as given (do not mention gender).
- Then mention what the client told us (goals, wishes, exercise habits; these may be written in Japanese, translate the meaning) and how we will approach it.
- Do not add a closing such as "We look forward to seeing you" (it is at the end of the email already).
- Never promise results (e.g. "you will lose 5 kg"), never claim medical effects, never use the words "treatment" or "massage".
- Do not say the studio has parking, changing rooms or other facilities. If the client comes by car or bicycle, you may say "If you have any questions about parking, just let us know."
- Output only the line itself. No preface, no quotation marks, no explanation.`;

function sourceText(s: NoteSource): string {
  return [
    s.goals && `お悩み・目的: ${s.goals}`,
    s.wish && `詳しい内容・ご要望: ${s.wish}`,
    s.habit && `運動習慣: ${s.habit}`,
    s.parking && `来店方法・駐車場: ${s.parking}`,
    s.people && `利用人数: ${s.people}`,
    s.trainer && `担当トレーナー: ${s.trainer}`,
  ].filter(Boolean).join("\n");
}

/** AI が使えないときの決まった言い回し（目的の最初の項目に触れるだけ） */
export function fallbackPersonalNoteJa(s: NoteSource): string {
  const goal = (s.goals ?? "").split(/[、,]/)[0]?.trim();
  if (!goal) return "";
  return `「${goal}」というご希望を伺いましたので、当日はそこを中心に、無理のない内容でご案内いたします。どうぞ気軽にお越しください。`;
}

/** 英語の決まった言い回し（申込の中身は日本語のことが多いので、引用しない） */
export function fallbackPersonalNoteEn(s: NoteSource): string {
  if (!(s.goals ?? "").trim()) return "";
  return "We will focus on what you told us you would like to work on, at a pace that feels comfortable for you. Just come along and relax.";
}

export async function writePersonalNote(s: NoteSource, lang: "ja" | "en" = "ja"): Promise<{ text: string; by: "ai" | "template" }> {
  const en = lang === "en";
  const fallbackPersonalNote = en ? fallbackPersonalNoteEn : fallbackPersonalNoteJa;
  const input = sourceText(s);
  if (!input) return { text: "", by: "template" };
  if (!process.env.ANTHROPIC_API_KEY) return { text: fallbackPersonalNote(s), by: "template" };
  try {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 25_000, maxRetries: 1 });
    const res = await anthropic.messages.create({
      model: process.env.MAIL_NOTE_MODEL?.trim() || "claude-opus-5-5",
      max_tokens: 2000,
      output_config: { effort: "low" },
      system: en ? SYSTEM_EN : SYSTEM,
      messages: [{ role: "user", content: en ? `What the client told us:\n${input}` : `お客様の申込内容：\n${input}` }],
    });
    if (res.stop_reason === "refusal") return { text: fallbackPersonalNote(s), by: "template" };
    const text = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim()
      .replace(/^[「『]|[」』]$/g, "");
    if (!text) return { text: fallbackPersonalNote(s), by: "template" };
    return { text, by: "ai" };
  } catch (e) {
    console.error("[trial-personal-note] AIでの作文に失敗", e);
    return { text: fallbackPersonalNote(s), by: "template" };
  }
}

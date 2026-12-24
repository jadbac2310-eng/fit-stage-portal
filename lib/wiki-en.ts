import { unstable_cache } from "next/cache";
import Anthropic from "@anthropic-ai/sdk";

/**
 * ハンドブック（ビジョン・ルール）の英語（2026-12-24 尚樹「英語にならない」）。
 *
 * 英語の画面で開いたときだけ、日本語のページを AI で英語にする。DB には保存しない。
 * 訳は Next のデータのキャッシュに残す（鍵に日本語の文そのものが入るので、ページを直すと自動で訳し直す）。
 * 訳せなかったときは投げる（失敗をキャッシュしない）。呼ぶ側で日本語に戻す。
 * モデルは Vercel の WIKI_TRANSLATE_MODEL（無ければ LINE_TRANSLATE_MODEL、それも無ければ claude-haiku-5-5）。
 */

const GLOSSARY = `Use these English words:
- 体験レッスン / 体験 → trial session
- 回数券 → session pass
- 出張パーソナル / 出張 → on-site (mobile) personal training / on-site session
- 店舗 → studio. 江坂店 → Esaka studio, 庄内店 → Shonai studio, 曽根城山店 → Sone-Shiroyama studio
- お客さま / お客様 → client
- トレーナー → trainer
- 代表 → the owner
- 入会金 → joining fee
- ポータル → the portal
- 大殺界 → recharge period`;

const PAGE_SYSTEM = `You translate pages of FIT STAGE's internal staff handbook from Japanese into natural, plain English for trainers whose first language is English. FIT STAGE is a personal training company in Osaka, Japan.

Rules:
- Output only the translated page. No notes, no preface.
- Keep the Markdown exactly: headings, lists, tables, bold, links and line breaks. Translate link text, keep every URL as it is.
- Keep every number, yen amount, date, time, phone number and emoji as in the original.
- Keep people's names as written.
- Write short, clear sentences.

${GLOSSARY}`;

const TITLE_SYSTEM = `You translate one page title of FIT STAGE's internal staff handbook from Japanese into short, natural English.
Output only the English title, on one line, with no quotes.

${GLOSSARY}`;

function model(): string {
  return process.env.WIKI_TRANSLATE_MODEL?.trim() || process.env.LINE_TRANSLATE_MODEL?.trim() || "claude-haiku-5-5";
}

async function translate(system: string, text: string, maxTokens: number): Promise<string> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("no ANTHROPIC_API_KEY");
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 60_000, maxRetries: 1 });
  const res = await anthropic.messages.create({
    model: model(),
    max_tokens: maxTokens,
    system,
    messages: [{ role: "user", content: text }],
  });
  if (res.stop_reason === "max_tokens") throw new Error("translation cut off");
  const out = res.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
  if (!out) throw new Error("empty translation");
  return out;
}

const cachedPage = unstable_cache(
  async (content: string) => translate(PAGE_SYSTEM, content, 8000),
  ["wiki-en-page-v1"],
  { revalidate: false, tags: ["wiki-en"] },
);

const cachedTitle = unstable_cache(
  async (title: string) => (await translate(TITLE_SYSTEM, title, 200)).split("\n")[0].replace(/^["「]|["」]$/g, "").trim(),
  ["wiki-en-title-v1"],
  { revalidate: false, tags: ["wiki-en"] },
);

/** ページの本文の英語。訳せなければ null（日本語のまま出す） */
export async function englishPage(content: string): Promise<string | null> {
  if (!content.trim()) return content;
  try {
    return await cachedPage(content);
  } catch (e) {
    console.error("[wiki-en] 本文を英語にできませんでした", e instanceof Error ? e.message : e);
    return null;
  }
}

/** 題名の英語（日本語 → 英語の対応表）。訳せなかった題名は日本語のまま */
export async function englishTitles(titles: string[]): Promise<Map<string, string>> {
  const uniq = [...new Set(titles.filter((t) => t.trim()))];
  const pairs = await Promise.all(uniq.map(async (t) => {
    try { return [t, await cachedTitle(t)] as const; }
    catch (e) {
      console.error("[wiki-en] 題名を英語にできませんでした", e instanceof Error ? e.message : e);
      return [t, t] as const;
    }
  }));
  return new Map(pairs);
}

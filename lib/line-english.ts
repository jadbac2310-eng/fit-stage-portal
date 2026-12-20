import Anthropic from "@anthropic-ai/sdk";
import { createAdminClient } from "./supabase";

/**
 * ポータルから届く LINE を、英語で受け取る人には英語つきで送る（2026-12-20 尚樹「外人には英語でライン飛ばしてあげたい」
 * →「サム・カール・ルーク全員」「英語と日本語を並べる」）。
 * - だれが英語か：担当者マスタの「ポータルから届く LINE を英語でも受け取る」（members.line_lang = 'en'）。
 * - 送る前に日本語の知らせを AI で英語にし、英語の下に元の日本語を並べる。名前・日時・金額・URL はそのまま。
 * - 訳せなかったとき・日本語の字が無いときは、元の日本語だけを送る（知らせが止まらないことを優先）。
 */

const JA = /[\u3040-\u30ff\u3400-\u9fff]/;
const LINE_TEXT_MAX = 5000;
export const BILINGUAL_RULE = "────────\n日本語";

/** 英語と日本語を並べた LINE のメッセージ（1通に入らなければ2通に分ける） */
export function bilingualMessages(en: string, ja: string): string[] {
  const one = `${en.trim()}\n\n${BILINGUAL_RULE}\n${ja}`;
  if (one.length <= LINE_TEXT_MAX) return [one];
  return [en.trim().slice(0, LINE_TEXT_MAX), ja.slice(0, LINE_TEXT_MAX)];
}

export function needsTranslation(text: string): boolean {
  return JA.test(text);
}

let cache: { at: number; ids: Set<string> } | null = null;

/** 英語で受け取る人の LINE のユーザー id（60秒だけ覚えておく） */
async function englishLineUserIds(): Promise<Set<string>> {
  if (cache && Date.now() - cache.at < 60_000) return cache.ids;
  const { data, error } = await createAdminClient().from("members").select("line_user_id").eq("line_lang", "en");
  // 列がまだ無い環境などでは、だれも英語にしない（今までどおり日本語で届く）
  const ids = new Set<string>(error ? [] : (data ?? []).map((r: { line_user_id: string | null }) => r.line_user_id).filter((v): v is string => !!v));
  cache = { at: Date.now(), ids };
  return ids;
}

const SYSTEM = `You translate short Japanese LINE notifications from a personal training company's staff portal (FIT STAGE) into natural, plain English for its trainers.
Rules:
- Output only the English translation. No notes, no quotes, no preface.
- Keep every URL, number, date, time, yen amount, emoji and line break exactly as in the original.
- Keep people's names and place names as written (do not translate or romanize them).
- Keep it short and friendly, the way a colleague would write.`;

async function translate(text: string): Promise<string | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  try {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 20_000, maxRetries: 1 });
    const res = await anthropic.messages.create({
      model: process.env.LINE_TRANSLATE_MODEL?.trim() || "claude-haiku-5-5",
      max_tokens: 2000,
      system: SYSTEM,
      messages: [{ role: "user", content: text }],
    });
    const out = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();
    return out || null;
  } catch (e) {
    console.error("[line-english] 英語にできませんでした", e instanceof Error ? e.message : e);
    return null;
  }
}

/** 送る相手に合わせたメッセージ（英語の人には英語つき。それ以外は元のまま） */
export async function messagesFor(to: string, text: string): Promise<string[]> {
  if (!needsTranslation(text)) return [text];
  let english: Set<string>;
  try {
    english = await englishLineUserIds();
  } catch {
    return [text];
  }
  if (!english.has(to)) return [text];
  const en = await translate(text);
  return en ? bilingualMessages(en, text) : [text];
}

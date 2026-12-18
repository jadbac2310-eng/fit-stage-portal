"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { getSurveyByToken, notifySurveyAnswer, saveSurveyAnswers, setSurveyOptOut } from "@/lib/surveys";

/**
 * お客様がアンケートを送った（ログイン不要。リンクの合言葉で、その1回分だけ答えられる）。
 * 低い点・ご紹介の希望は、お客様の画面を待たせずに LINE で知らせる。
 */
export async function submitSurveyAction(token: string, raw: Record<string, unknown>): Promise<{ ok: true } | { ok: false; reason: string }> {
  const r = await saveSurveyAnswers(token, raw);
  if (!r.ok) return { ok: false, reason: r.reason };
  revalidatePath("/voices");
  after(() => notifySurveyAnswer(r.survey, r.answers));
  return { ok: true };
}

/** 「今後のアンケートを受け取らない」（ボタンを押したときだけ。リンクを開いただけでは止めない） */
export async function stopSurveysAction(token: string): Promise<{ ok: boolean }> {
  const s = await getSurveyByToken(token);
  if (!s) return { ok: false };
  const ok = await setSurveyOptOut(s.customerId, true);
  if (ok) revalidatePath("/voices");
  return { ok };
}

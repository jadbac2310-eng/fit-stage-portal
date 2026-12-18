"use server";

import { revalidatePath } from "next/cache";
import { getCurrentMember } from "@/lib/members";
import { deleteUnansweredSurvey, markSurveySentByLine, setSurveyOptOut } from "@/lib/surveys";
import { canSeeVoices } from "./access";

async function guard(): Promise<boolean> {
  return canSeeVoices(await getCurrentMember());
}

/** LINE・WhatsApp で送ったので「送った」にする */
export async function markSentAction(id: string): Promise<{ ok: boolean }> {
  if (!(await guard())) return { ok: false };
  const ok = await markSurveySentByLine(id);
  revalidatePath("/voices");
  return { ok };
}

/** 送らないことにした（答えていないものだけ消す） */
export async function skipSurveyAction(id: string): Promise<{ ok: boolean }> {
  if (!(await guard())) return { ok: false };
  const ok = await deleteUnansweredSurvey(id);
  revalidatePath("/voices");
  return { ok };
}

/** このお客様にはアンケートを送らない／送るに戻す */
export async function setOptOutAction(customerId: string, optOut: boolean): Promise<{ ok: boolean }> {
  if (!(await guard())) return { ok: false };
  const ok = await setSurveyOptOut(customerId, optOut);
  revalidatePath("/voices");
  return { ok };
}

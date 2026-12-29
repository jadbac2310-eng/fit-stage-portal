import { getCurrentIsAdmin, getCurrentMember, getMembers } from "@/lib/members";
import { getLang } from "@/lib/i18n-server";
import { makeT } from "@/lib/i18n";
import { loadPipeline, syncPipeline, loadInterviewEvents } from "@/lib/pipeline";
import type { PipelineSyncReport } from "@/lib/pipeline-types";
import { PipelineView } from "./pipeline-view";
import { canEditPipeline } from "@/lib/pipeline-access";
import type { PipelineKind } from "@/lib/pipeline-types";
import { getWhatsappMessages } from "@/lib/whatsapp-inbox";
import { waTypeLabel, type WaChatLine } from "@/lib/whatsapp-logic";
import { normPhone } from "@/lib/join-match";
import { headers } from "next/headers";
import { whatsappWebhookKey } from "@/lib/whatsapp-key";
import { createAdminClient } from "@/lib/supabase";
import { getStores } from "@/lib/stores";
import { loadTrialFlow } from "@/lib/trial-flow-load";
import { guessOwner } from "@/lib/pipeline-owner";

/** 管理者に出す「WhatsApp をつなぐ」の中身（受け口の URL と、最後に届いた時刻） */
async function lastWebhookHit(): Promise<{ at: string; summary: string } | undefined> {
  try {
    const { data } = await createAdminClient().from("activity_logs").select("created_at, summary")
      .eq("entity_type", "whatsapp_webhook").order("created_at", { ascending: false }).limit(1);
    const r = data?.[0] as { created_at?: string; summary?: string } | undefined;
    return r?.created_at ? { at: r.created_at, summary: r.summary ?? "" } : undefined;
  } catch {
    return undefined;
  }
}

async function whatsappSetup(): Promise<{ url?: string; lastAt?: string; tableMissing: boolean; lastHit?: { at: string; summary: string } }> {
  const key = whatsappWebhookKey();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const url = key && host ? `https://${host}/api/whatsapp/webhook?key=${key}` : undefined;
  const lastHit = await lastWebhookHit();
  try {
    const { data, error } = await createAdminClient().from("whatsapp_messages").select("sent_at").order("sent_at", { ascending: false }).limit(1);
    if (error) return { url, tableMissing: true, lastHit };
    return { url, lastAt: (data?.[0] as { sent_at?: string } | undefined)?.sent_at, tableMissing: false, lastHit };
  } catch {
    return { url, tableMissing: true, lastHit };
  }
}

/** WhatsApp の人の、やりとり（両方向）。開いた行の中に出す。1人40通まで */
async function whatsappChats(entries: Awaited<ReturnType<typeof loadPipeline>>["entries"], en: boolean): Promise<Record<string, WaChatLine[]>> {
  const wa = entries.filter((e) => e.source === "whatsapp" && e.phone);
  if (wa.length === 0) return {};
  let msgs: Awaited<ReturnType<typeof getWhatsappMessages>> = [];
  try {
    msgs = await getWhatsappMessages({ sinceDays: 60, limit: 5000 });
  } catch {
    return {};
  }
  const byPhone = new Map<string, WaChatLine[]>();
  for (const m of msgs) {
    const k = normPhone(m.wa_id);
    if (!k) continue;
    const list = byPhone.get(k) ?? [];
    list.push({ dir: m.direction, type: m.message_type, text: m.text ?? waTypeLabel(m.message_type, en), at: m.sent_at });
    byPhone.set(k, list);
  }
  const out: Record<string, WaChatLine[]> = {};
  for (const e of wa) {
    const list = byPhone.get(normPhone(e.phone));
    if (list && list.length > 0) out[e.id] = list.slice(-40);
  }
  return out;
}

/**
 * 応募者・新規のお客さま（2026-12-17 尚樹「トレーナー応募は全部ポータルにリストアップ。連絡がついているか、日程が決まっているかを
 * 全部確認できるように。LINE と Gmail でやり取りしている新規のお客さんもリストアップ。全部随時更新で」）。
 * 2026-12-17 の夜、尚樹「お客さんとトレーナーの応募を同じところに入れないで」で、画面を2つに分けた：
 * トレーナー応募 /recruits ・ 新規のお客さま /leads（どちらもこの関数で描く。/pipeline は古いリンク用の転送）。
 * 開いたときに取り込み（60秒に1回まで）、表から読んで出す。管理者とスタッフが見られる（ログインが要る）。
 * 外した行（hidden）は、管理者が「外した行も見る」を押したときだけ渡す。
 */
export async function renderPipeline(
  kind: PipelineKind,
  searchParams: Promise<{ hidden?: string }>,
) {
  const [me, isAdmin, lang] = await Promise.all([getCurrentMember(), getCurrentIsAdmin(), getLang()]);
  const t = makeT(lang);
  if (!me) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <p className="text-4xl">🔒</p>
        <p className="text-sm font-semibold text-gray-600">{t("ログインしている担当者だけが見られます", "Only signed-in staff can see this page")}</p>
      </div>
    );
  }

  const { hidden } = await searchParams;
  const showHidden = isAdmin && hidden === "1";

  let report: PipelineSyncReport = { tableMissing: false };
  try {
    report = await syncPipeline();
  } catch {
    report = { tableMissing: false, failed: true };
  }
  let entries: Awaited<ReturnType<typeof loadPipeline>>["entries"] = [];
  let tableMissing = report.tableMissing;
  try {
    const loaded = await loadPipeline({ includeHidden: showHidden });
    entries = loaded.entries;
    tableMissing = tableMissing || loaded.tableMissing;
  } catch {
    report = { ...report, failed: true };
  }

  // 担当（2026-12-29〜）：名前を出すための一覧と、まだ分からない行の「見込み」（受付の担当。保存しない）
  const allMembers = await getMembers().catch(() => []);
  const people = Object.fromEntries(allMembers.map((m) => [m.id, m.name]));
  const desk = allMembers.filter((m) => canEditPipeline(m) && !m.isAdmin);
  const ownerOptions = allMembers.filter((m) => canEditPipeline(m)).map((m) => ({ id: m.id, name: m.name }));
  entries = entries.map((e) => (e.ownerId ? e : { ...e, ownerGuessId: guessOwner(e, desk) }));

  const renderedAt = new Date().getTime();
  const chats = kind === "lead" ? await whatsappChats(entries, lang === "en") : {};
  const waSetup = kind === "lead" && isAdmin ? await whatsappSetup() : undefined;
  // 日程が決まった人の「体験までの流れ」（2026-12-29〜。読めなくても画面は出す）
  const trialFlow = kind === "lead" ? await loadTrialFlow(renderedAt).catch(() => undefined) : undefined;
  // 面談の予定に入れる人を選ぶための一覧と、この画面で作った予定の参加者（2026-12-18〜）
  const [staff, interviewEvents] = kind === "applicant"
    ? await Promise.all([
        getMembers().then((ms) => ms.map((m) => ({ id: m.id, name: m.name }))).catch(() => []),
        loadInterviewEvents().catch(() => ({})),
      ])
    : [[], {}];

  // 「顧客と体験を登録」で選ぶ担当者と店舗（新規のお客さまで、直せる人だけ。2026-12-21）
  const trialOptions = kind === "lead" && canEditPipeline(me)
    ? await Promise.all([getMembers().catch(() => []), getStores().catch(() => [])]).then(([ms, ss]) => ({
        trainers: ms.map((m) => ({ id: m.id, name: m.name })),
        stores: ss.map((st) => ({ id: st.id, name: st.name })),
      }))
    : undefined;

  return (
    <PipelineView
      trialOptions={trialOptions}
      trialFlow={trialFlow}
      people={people}
      ownerOptions={ownerOptions}
      isAdmin={isAdmin}
      canEdit={canEditPipeline(me)}
      entries={entries}
      kind={kind}
      showHidden={showHidden}
      tableMissing={tableMissing}
      // Gmail が読めなかった理由は管理者にだけ（スタッフには「メールの分は少し古いかも」だけ）
      mailProblem={report.mailProblem ? (isAdmin ? report.mailProblem : "hidden") : undefined}
      failed={!!report.failed}
      now={renderedAt}
      chats={chats}
      waSetup={waSetup}
      staff={staff}
      interviewEvents={interviewEvents}
      currentMemberId={me.id}
    />
  );
}

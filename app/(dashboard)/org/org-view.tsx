"use client";

import { useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { PageTitle } from "@/components/ui/page-title";
import { useLang, useT } from "@/components/i18n/lang-provider";
import type { OrgContact } from "@/lib/org-contact-types";
import { ContactSheet } from "./contact-sheet";
import { ORG_AREAS, type OrgChart, type OrgPerson, type OrgTeam } from "@/lib/org-chart";

/**
 * 組織図の画面（2027-01-02）。上の濃紺の所＝代表から2つのチームへの枝、下＝チームごとのエリア別の顔ぶれ。
 * 上の札でエリアを選ぶと、その人だけが残る（両方のチームから）。
 */
export function OrgView({ chart, meId, canEdit, contacts }: {
  chart: OrgChart; meId?: string; canEdit: boolean;
  /** 管理者と受付の担当（サム・野口）にだけ渡ってくる。無ければ、押しても何も起きない（ボタンにしない） */
  contacts?: Record<string, OrgContact>;
}) {
  const t = useT();
  const lang = useLang();
  const [area, setArea] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = contacts ? setOpenId : undefined;
  const areas = ORG_AREAS.filter((a) => chart.areaKeys.includes(a.key));
  const picked = areas.find((a) => a.key === area);
  const inArea = (key: string) =>
    new Set([chart.global, chart.japan].flatMap((x) => x.areas.find((a) => a.key === key)?.people ?? []).map((p) => p.id)).size;
  const opened = openId
    ? [chart.owner, chart.global.lead, chart.japan.lead, ...chart.hq, ...[chart.global, chart.japan].flatMap((x) => [...x.areas.flatMap((a) => a.people), ...x.noArea])].find((p) => p?.id === openId)
    : undefined;
  const noArea = [...chart.global.noArea, ...chart.japan.noArea];

  return (
    <div className="max-w-5xl mx-auto">
      <PageTitle title={t("組織図", "Organization")} sub={t("だれが、どのチームで、どのエリアにいるか", "Who is on which team, and in which area")} />

      {/* 代表 → 2つのチーム */}
      <div className="bg-navy-900 text-white pt-6 border-t-4 border-gold-500">
        {chart.owner && (
          <div className="flex flex-col items-center">
            <Tap id={chart.owner.id} open={open} className="flex flex-col items-center">
              <Face p={chart.owner} size="xl" me={chart.owner.id === meId} />
              <span className="block mt-2 text-[11px] tracking-[0.2em] text-gold-200">{t("代表", "FOUNDER")}</span>
              <span className="block text-lg font-bold leading-tight">{lang === "en" ? chart.owner.en : chart.owner.ja}</span>
            </Tap>
          </div>
        )}
        {/* 縦の線。途中から本部の枝が右へ出る */}
        <div className="relative">
          <span aria-hidden className="absolute left-1/2 top-0 bottom-0 w-px bg-gold-500" />
          <div className="ml-[50%] py-4 flex items-center">
            {chart.hq.length > 0 && (
              <>
                <span aria-hidden className="w-4 sm:w-10 h-px bg-gold-500 flex-shrink-0" />
                <div className="min-w-0 mr-2 border border-white/25 px-2.5 py-2 sm:flex sm:gap-5 space-y-1.5 sm:space-y-0">
                  {chart.hq.map((p) => (
                    <Tap key={p.id} id={p.id} open={open} className="flex items-center gap-2 min-w-0 text-left">
                      <Face p={p} size="xs" me={p.id === meId} />
                      <span className="block min-w-0">
                        <span className="block text-xs font-bold leading-tight break-keep">{lang === "en" ? p.en : p.ja}</span>
                        <span className="block text-[10px] text-white/70 leading-tight">{lang === "en" ? p.noteEn : p.note}</span>
                      </span>
                    </Tap>
                  ))}
                </div>
              </>
            )}
            {chart.hq.length === 0 && <span className="h-4" />}
          </div>
        </div>
        <div className="grid grid-cols-2 relative">
          <span aria-hidden className="absolute top-0 left-1/4 right-1/4 h-px bg-gold-500" />
          <LeadCard team={chart.global} title={t("グローバルチーム", "Global Team")} role={t("統括", "Head of team")} me={meId} open={open} />
          <LeadCard team={chart.japan} title={t("日本語チーム", "Japanese Team")} role={t("受付・お客さま担当", "Reception & client care")} me={meId} open={open} />
        </div>
      </div>

      {open && (
        <p className="bg-gold-50 border-x border-b border-[var(--portal-line)] px-3 py-2 text-xs text-gray-700">
          {t("名前か写真を押すと、LINE・電話・メールが出ます（管理者・サム・あいみさんだけに見えます）。", "Tap a name or photo for LINE, phone and email. Only admins, Sam and Aimi can see this.")}
        </p>
      )}

      {/* エリアの札 */}
      <div className="bg-white border-x border-b border-[var(--portal-line)] px-3 py-3">
        <div className="flex flex-wrap gap-1.5">
          <AreaChip active={!area} onClick={() => setArea(null)} label={t("全エリア", "All areas")} />
          {areas.map((a) => (
            <AreaChip key={a.key} active={area === a.key} onClick={() => setArea(area === a.key ? null : a.key)} label={lang === "en" ? a.en : a.ja} count={inArea(a.key)} />
          ))}
        </div>
        {picked?.stores && (
          <p className="mt-2 text-xs text-gray-600">{t("この地域の店舗：", "Studios here: ")}{lang === "en" ? picked.storesEn : picked.stores}</p>
        )}
      </div>

      {/* チームごとのエリア別 */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2 items-start">
        <TeamPanel team={chart.global} title={t("グローバルチーム", "Global Team")} sub={t("英語などで教えるトレーナー", "Trainers who coach in English and more")} area={area} meId={meId} open={open} />
        <TeamPanel team={chart.japan} title={t("日本語チーム", "Japanese Team")} sub={t("日本語で教えるトレーナー", "Trainers who coach in Japanese")} area={area} meId={meId} open={open} />
      </div>

      {canEdit && (
        <p className="mt-4 text-xs text-gray-500 leading-relaxed">
          {t("エリアは「トレーナー・スタッフ」の「エリア・時間帯」に入れた都道府県・市から出ます。入れて保存すると、ここも変わります。", "Areas come from “Areas & hours” on the Trainers & staff page. Save there and this chart updates.")}
          {noArea.length > 0 && t(`（エリアがまだの人：${noArea.map((p) => p.ja).join("・")}）`, ` (No area yet: ${noArea.map((p) => p.en).join(", ")})`)}
          {" "}<Link href="/master/members" className="text-blue-600 underline underline-offset-2">{t("トレーナー・スタッフを開く", "Open Trainers & staff")}</Link>
        </p>
      )}

      {opened && contacts && (
        <ContactSheet
          key={opened.id} person={opened} contact={contacts[opened.id]} onClose={() => setOpenId(null)}
          face={<Face p={opened} size="lg" />}
        />
      )}
    </div>
  );
}

type Open = ((id: string) => void) | undefined;

/** 連絡先を見られる人にだけ、押せるボタンにする */
function Tap({ id, open, className, children }: { id: string; open: Open; className: string; children: React.ReactNode }) {
  return open
    ? <button type="button" aria-haspopup="dialog" onClick={() => open(id)} className={cn(className, "transition active:opacity-60 hover:opacity-80")}>{children}</button>
    : <div className={className}>{children}</div>;
}

function LeadCard({ team, title, role, me, open }: { team: OrgTeam; title: string; role: string; me?: string; open: Open }) {
  const t = useT();
  const lang = useLang();
  return (
    <div className="flex flex-col items-center text-center px-2 pb-5">
      <span aria-hidden className="w-px h-5 bg-gold-500" />
      <p className="bg-gold-500 text-navy-900 whitespace-nowrap text-[11px] sm:text-sm font-bold px-2.5 sm:px-3 py-1 mb-3">{title}</p>
      {team.lead && (
        <Tap id={team.lead.id} open={open} className="flex flex-col items-center">
          <Face p={team.lead} size="lg" me={team.lead.id === me} />
          <span className="block mt-2 text-[11px] text-gold-200 leading-tight">{role}</span>
          <span className="block text-base font-bold leading-tight mt-0.5">{lang === "en" ? team.lead.en : team.lead.ja}</span>
        </Tap>
      )}
      <p className="mt-1.5 text-xs text-white/80">{t(`トレーナー ${team.count}名`, `${team.count} trainers`)}</p>
    </div>
  );
}

function TeamPanel({ team, title, sub, area, meId, open }: { team: OrgTeam; title: string; sub: string; area: string | null; meId?: string; open: Open }) {
  const t = useT();
  const lang = useLang();
  const rows = team.areas.filter((a) => !area || a.key === area);
  return (
    <section className="min-w-0 bg-white border border-[var(--portal-line)]">
      <div className="flex items-baseline gap-2 px-3 py-2.5 border-b-2 border-[var(--portal-navy)]">
        <span aria-hidden className="w-2.5 h-2.5 bg-[var(--portal-gold)] flex-shrink-0 self-center" />
        <h2 className="text-sm font-bold text-gray-900 whitespace-nowrap">{title}</h2>
        <p className="text-[11px] text-gray-500 min-w-0 truncate">{sub}</p>
      </div>
      {rows.map((a) => {
        const def = ORG_AREAS.find((x) => x.key === a.key);
        return <AreaRow key={a.key} label={(lang === "en" ? def?.en : def?.ja) ?? ""} people={a.people} meId={meId} open={open} />;
      })}
      {!area && team.noArea.length > 0 && <AreaRow label={t("未登録", "No area yet")} people={team.noArea} meId={meId} open={open} muted />}
      {rows.length === 0 && area && <p className="px-3 py-5 text-sm text-gray-500 text-center">{t("このエリアのトレーナーは、まだいません", "No trainer in this area yet")}</p>}
    </section>
  );
}

function AreaRow({ label, people, meId, muted, open }: { label: string; people: OrgPerson[]; meId?: string; muted?: boolean; open: Open }) {
  const t = useT();
  const lang = useLang();
  return (
    <div className="flex border-b last:border-b-0 border-[var(--portal-line)]">
      <div className={cn("w-16 sm:w-20 flex-shrink-0 flex flex-col items-center justify-center text-center px-1 py-3", muted ? "bg-gray-100 text-gray-500" : "bg-navy-900 text-white")}>
        <p className={cn("font-bold leading-tight", label.length > 4 ? "text-[11px]" : "text-[15px]")}>{label}</p>
        <p className={cn("text-[11px] mt-0.5", muted ? "text-gray-500" : "text-gold-200")}>{t(`${people.length}名`, `${people.length}`)}</p>
      </div>
      <ul className="flex-1 min-w-0 grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-x-2 gap-y-3 px-2.5 py-3">
        {people.map((p) => (
          <li key={p.id} className="min-w-0 flex items-center">
            <Tap id={p.id} open={open} className="w-full flex items-center gap-2 min-w-0 text-left">
              <Face p={p} size="md" me={p.id === meId} />
              <span className="block min-w-0">
                <span className={cn("block text-[13px] font-bold text-gray-900 leading-tight break-keep", open && "underline decoration-gold-500 decoration-1 underline-offset-4")}>{lang === "en" ? p.en : p.ja}</span>
                {(p.note || p.noteEn) && <span className="block text-[10px] text-gray-500 leading-tight mt-0.5 break-keep">{lang === "en" ? p.noteEn : p.note}</span>}
                {p.extra && <span className="inline-block mt-0.5 whitespace-nowrap text-[10px] leading-tight px-1 py-px bg-gold-50 text-gold-600 border border-gold-200">{t("兼任", "Both teams")}</span>}
              </span>
            </Tap>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AreaChip({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count?: number }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={cn("px-2.5 py-1.5 text-xs font-bold border transition", active ? "bg-navy-900 text-white border-navy-900" : "bg-white text-blue-700 border-[var(--portal-line)] hover:bg-blue-50")}>
      {label}{count !== undefined && <span className={cn("ml-1", active ? "text-gold-200" : "text-gold-600")}>{count}</span>}
    </button>
  );
}

const FACE = { xl: "w-24 h-24 text-3xl border-[3px]", lg: "w-20 h-20 text-2xl border-2", md: "w-10 h-10 sm:w-11 sm:h-11 text-base border", xs: "w-7 h-7 text-xs border" } as const;

/** 丸い写真。写真が無い人は名前の頭の1字 */
function Face({ p, size, me }: { p: OrgPerson; size: keyof typeof FACE; me?: boolean }) {
  const lang = useLang();
  const cls = cn("rounded-full flex-shrink-0 border-gold-500", FACE[size], me && "ring-2 ring-gold-500 ring-offset-1");
  return p.photo
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={p.photo} alt="" className={cn(cls, "object-cover bg-gray-100")} loading={size === "md" ? "lazy" : undefined} />
    : <span aria-hidden className={cn(cls, "flex items-center justify-center font-bold bg-blue-100 text-blue-700")}>{(lang === "en" ? p.en : p.ja).slice(0, 1)}</span>;
}

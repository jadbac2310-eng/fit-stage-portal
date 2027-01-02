import Link from "next/link";
import { AlertTriangle, Globe, ClipboardCheck, PenLine, UserPlus } from "lucide-react";
import { makeT, type Lang } from "@/lib/i18n";

/**
 * 「体験の入れ方（4つ）」（2026-12-05 尚樹「体験でどこから入れるパターンがある？」→「わかりやすくまとめて。体験いれるの忘れないように」）。
 *
 * 体験がポータルに入る道は、この3つだけ（コードで確かめた。前にあった /api/consultation-webhook は使っていなかったので同日に消した）：
 *   ① HPの体験予約フォーム → 自動で顧客と体験ができる（app/api/reserve-webhook）
 *   ② 同意の記録の「体験レッスンを登録」 → 同意のリンクで届いた人（master/consents/actions.ts）
 *   ③ 体験レッスンの画面の「追加」 → 手で全部入れる。同意の記録は残らない（lessons/trial/actions.ts）
 *   ④ 新規のお客さま（/leads）の行の「顧客と体験を登録」 → WhatsApp・LINE・メールで来た人（2026-12-21〜。2026-12-23 にこの箱にも足した）
 * 体験レッスンの画面・ポータルの地図に置く。pendingConsents は「同意は届いたのに、体験がまだ登録されていない」件数。
 * 道を足したり変えたら、ここと AGENTS.md の「体験の入れ方」を直す。
 */
export function TrialEntryGuide({ lang = "ja", pendingConsents = 0, inBox = false }: { lang?: Lang; pendingConsents?: number; /** 「体験の入力の仕方」の箱の中に置くとき（題と枠を出さない） */ inBox?: boolean }) {
  const t = makeT(lang);
  const rows = [
    {
      icon: Globe,
      title: t("① お客様がHPのフォームで申し込んだ", "① The customer booked on the website form"),
      how: t("自動で入ります（何もしなくてよい）。手で「追加」すると2件になるので、追加しない。", "Added automatically — do nothing. Don't add it again by hand, or it will be doubled."),
    },
    {
      icon: ClipboardCheck,
      title: t("② LINE・WhatsAppで日程を決めた", "② You set the date on LINE / WhatsApp"),
      how: t("「お客様に送る」① で同意のリンクを送る → 届いたら「同意の記録」の「体験レッスンを登録」。", "Send the consent link (Send to customer ①) → when it arrives, press \"Register trial\" in Consent records."),
      link: { href: "/master/consents", label: t("同意の記録へ", "Consent records") },
    },
    {
      icon: UserPlus,
      title: t("③ 「新規のお客さま」に出ている人（WhatsApp・LINE・メール）", "③ Someone in New clients (WhatsApp, LINE, email)"),
      how: t("「新規のお客さま」でその人の行の「顧客と体験を登録」。届いた名前・電話・メールが最初から入ります（LINE の表示名は本名に直す）。", "In New clients, press \"Add as client + trial\" on their row. Name, phone and email are filled in (change a LINE display name to their real name)."),
      link: { href: "/leads", label: t("新規のお客さまへ", "New clients") },
    },
    {
      icon: PenLine,
      title: t("④ 電話・紹介・その場で決まった", "④ Decided by phone, referral or in person"),
      how: t("「体験レッスン」の画面の「体験レッスンを追加」で入れる。リストにいない新しいお客様は、その中の「＋ 新しいお客様を登録する」で。同意の記録は残らないので、できれば同意のリンクも送る。", "Use \"Add trial lesson\" on the Trial lessons screen. For a new client, use \"+ Register a new client\" inside it. No consent is recorded, so send the consent link too if you can."),
      link: { href: "/send?type=agree", label: t("同意のリンクを送る", "Send consent link") },
    },
  ];

  return (
    <div className={inBox ? "px-3 pb-3 pt-0.5" : "bg-white rounded-2xl border border-gray-200 p-4"}>
      {!inBox && (
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm font-bold text-gray-900">{t("体験の入れ方（4つ）", "How a trial gets in (4 ways)")}</p>
          <Link href="/guide/trial" className="text-xs text-blue-600 underline underline-offset-2 flex-shrink-0">{t("くわしい入力の仕方", "Full guide")}</Link>
        </div>
      )}
      {!inBox && (
        <p className="text-[11px] text-gray-500 mt-0.5">{t("日程が決まったら、その日のうちにポータルへ。入っていない体験は、スケジュールにも歩合にも出ません。", "Enter it the same day the date is set. A trial that isn't entered won't show on the schedule or in commission.")}</p>
      )}

      {pendingConsents > 0 && (
        <Link href="/master/consents" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 transition">
          <AlertTriangle size={15} className="flex-shrink-0 mt-0.5" />
          <span>{t(`同意は届いたのに、体験がまだ登録されていない人が ${pendingConsents}件 あります → 同意の記録で「体験レッスンを登録」`, `${pendingConsents} consent(s) received with no trial registered yet → press "Register trial" in Consent records`)}</span>
        </Link>
      )}

      <ul className="mt-3 space-y-2">
        {rows.map((r) => {
          const Icon = r.icon;
          return (
            <li key={r.title} className="flex items-start gap-2.5">
              <Icon size={16} className="text-[var(--portal-navy)] flex-shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-gray-900">{r.title}</p>
                <p className="text-[11px] text-gray-600 mt-0.5 leading-relaxed">
                  {r.how}
                  {r.link && <> <Link href={r.link.href} className="text-blue-600 underline underline-offset-2 whitespace-nowrap">{r.link.label}</Link></>}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** 同意は届いたが、体験がまだ登録されていない件数（同意ボタンで届き、顧客とつながっていない記録） */
export function countPendingConsents(records: { form: string; customerId?: string }[]): number {
  return records.filter((r) => r.form.includes("同意ボタン") && !r.customerId).length;
}

"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Paperclip, RefreshCw } from "lucide-react";
import { PageTitle, tabsWrap, tabButton, tabCount } from "@/components/ui/page-title";
import { useLang, useT } from "@/components/i18n/lang-provider";
import { weekdayLabel, type Lang, type T } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { inTab, type MailInboxFailure, type MailInboxTab, type MailMessageView, type MailThreadView } from "@/lib/mail-inbox-types";

/**
 * メールの受信箱の画面（見るだけ）。
 * ここに渡ってくるスレッドは、サーバー（page.tsx の threadsFor）でその人に見せてよいものだけに絞ってある。
 * この部品の中で「見せる・見せない」を決めない（タブは、渡ってきたものの中での切り替えだけ）。
 */

const MONTH_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** 日本時間の表示（サーバーと端末で同じ文字になるよう、自分で組む） */
function jst(iso: string, lang: Lang, withDay = true): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  const time = `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
  if (!withDay) return time;
  const wd = weekdayLabel(lang, d.getUTCDay());
  return lang === "en"
    ? `${MONTH_EN[d.getUTCMonth()]} ${d.getUTCDate()} (${wd}) ${time}`
    : `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${wd}) ${time}`;
}

function failureText(failure: MailInboxFailure | "hidden", t: T): string {
  switch (failure) {
    case "not_configured":
      return t(
        "設定がありません。Vercel の環境変数 STORE_GMAIL_USER・STORE_GMAIL_APP_PASSWORD（体験の確定メールを送っているのと同じもの）を確かめてください。",
        "Not set up. Check the Vercel environment variables STORE_GMAIL_USER and STORE_GMAIL_APP_PASSWORD.",
      );
    case "auth":
      return t(
        "Gmail にログインできませんでした。アプリパスワードが違うか、2段階認証がオフになっています（体験の確定メールが送れているかも確かめてください）。",
        "Could not sign in to Gmail. The app password is wrong or 2-step verification is off.",
      );
    case "imap_disabled":
      return t(
        "この Gmail で IMAP が使えない設定になっています。Gmail の「設定 → メール転送と POP/IMAP」を確かめてください。",
        "IMAP is not available for this Gmail account. Check Gmail settings (Forwarding and POP/IMAP).",
      );
    case "timeout":
      return t(
        "Gmail からの返事に時間がかかり、20秒で打ち切りました。少し待って「更新」を押してください。",
        "Gmail took too long (stopped after 20 seconds). Wait a moment and press Refresh.",
      );
    case "network":
      return t(
        "Gmail につながりませんでした。少し待って「更新」を押してください。",
        "Could not reach Gmail. Wait a moment and press Refresh.",
      );
    case "unknown":
      return t(
        "メールを読めませんでした。Vercel のログ（[mail-inbox] の行）に理由のコードが出ています。",
        "Could not read the mail. The Vercel log ([mail-inbox]) has the reason code.",
      );
    default:
      return t("いま読めません。少し待ってから、もう一度開いてください。", "Mail can't be loaded right now. Please try again in a little while.");
  }
}

const badgeBase = "border font-bold whitespace-nowrap text-[10px] px-1 leading-4";

function Badges({ thread, isAdmin, t }: { thread: MailThreadView; isAdmin: boolean; t: T }) {
  const f = thread.flags;
  return (
    <span className="flex flex-wrap items-center gap-1">
      {f.english && <span className={cn(badgeBase, "bg-blue-50 text-blue-800 border-blue-300")}>{t("英語", "English")}</span>}
      {f.recruit && <span className={cn(badgeBase, "bg-gold-50 text-gold-600 border-gold-500")}>{t("応募", "Application")}</span>}
      {f.hpForm && <span className={cn(badgeBase, "bg-gray-100 text-gray-700 border-gray-300")}>{t("HPのフォーム", "Website form")}</span>}
      {f.auto && !f.hpForm && <span className={cn(badgeBase, "bg-white text-gray-500 border-gray-300")}>{t("自動のお知らせ", "Automated")}</span>}
      {f.sentOnly && <span className={cn(badgeBase, "bg-white text-gray-500 border-gray-300")}>{t("こちらから送信", "Sent by us")}</span>}
      {f.replied && <span className={cn(badgeBase, "bg-emerald-50 text-emerald-800 border-emerald-300")}>{t("返信済み", "Replied")}</span>}
      {isAdmin && f.staffVisible && <span className={cn(badgeBase, "bg-navy-900 text-white border-navy-900")}>{t("スタッフにも表示", "Staff can see")}</span>}
    </span>
  );
}

function Message({ m, lang, t }: { m: MailMessageView; lang: Lang; t: T }) {
  const outgoing = m.kind === "outgoing";
  return (
    <div className={cn("border px-3 py-2.5", outgoing ? "ml-4 md:ml-10 bg-blue-50 border-blue-200" : "mr-4 md:mr-10 bg-white border-[var(--portal-line)]")}>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-gray-500">
        {outgoing ? (
          <span className="font-bold text-blue-800">
            {t("FIT STAGE（こちらの返信）", "FIT STAGE (our reply)")}
            {m.toLabel && <span className="font-normal text-gray-500"> → {m.toLabel}</span>}
          </span>
        ) : (
          <>
            <span className="font-bold text-gray-900 text-sm break-all">{m.fromName || t("（差出人なし）", "(no sender)")}</span>
            {m.fromAddress && m.fromAddress !== m.fromName && <span className="break-all">{m.fromAddress}</span>}
          </>
        )}
        <span className="ml-auto tabular-nums whitespace-nowrap">{jst(m.at, lang)}</span>
      </div>
      {m.subject && <p className="mt-1 text-xs font-semibold text-gray-700 break-words">{m.subject}</p>}
      <p className="mt-1.5 text-sm text-gray-800 whitespace-pre-wrap break-words leading-relaxed">
        {m.text || <span className="text-gray-400">{t("（本文なし）", "(no text)")}</span>}
      </p>
      {m.truncated && (
        <p className="mt-1.5 text-[11px] text-gray-500">{t("（長いメールなので途中までです。全文は Gmail で）", "(Long email — shown in part. See Gmail for the full text.)")}</p>
      )}
      {m.attachments.length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {m.attachments.map((name, i) => (
            <li key={`${name}-${i}`} className="flex items-start gap-1 text-xs text-gray-600">
              <Paperclip size={12} className="mt-0.5 flex-shrink-0" />
              <span className="break-all">{name}</span>
            </li>
          ))}
          <li className="text-[11px] text-gray-500">{t("添付はファイル名だけです（ここからは開けません）", "Attachments: file names only (they can't be opened here)")}</li>
        </ul>
      )}
    </div>
  );
}

export function MailInboxView({
  isAdmin, reception = false, threads, fetchedAt, failure, capped = false, inboxOnly = false, account,
}: {
  isAdmin: boolean;
  /** 受付の担当（サム・野口）。日本語の人のメール・HPのフォームの通知も見える */
  reception?: boolean;
  /** その人に見せてよいスレッドだけ（サーバーで絞ったもの） */
  threads: MailThreadView[];
  fetchedAt: string | null;
  failure?: MailInboxFailure | "hidden";
  /** 直近14日に80通を超えるメールがあった（新しい80通だけ出している） */
  capped?: boolean;
  /** 「すべてのメール」の箱が見つからず、受信トレイだけを読んだ（こちらの返信は出ない） */
  inboxOnly?: boolean;
  /** 読んでいる Gmail（伏せた形。管理者だけ） */
  account?: string;
}) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<MailInboxTab>("all");
  const [open, setOpen] = useState<string | null>(null);

  const tabs: { key: MailInboxTab; label: string; short: string }[] = reception
    ? [
      { key: "all", label: t("すべて", "All"), short: t("すべて", "All") },
      { key: "people", label: t("人からのメール", "From people"), short: t("人から", "People") },
      { key: "english", label: t("英語", "English"), short: t("英語", "English") },
      { key: "recruit", label: t("トレーナーの応募", "Trainer applications"), short: t("応募", "Applications") },
    ]
    : isAdmin
    ? [
      { key: "all", label: t("すべて", "All"), short: t("すべて", "All") },
      { key: "people", label: t("人からのメール", "From people"), short: t("人から", "People") },
      { key: "english", label: t("英語", "English"), short: t("英語", "English") },
      { key: "recruit", label: t("トレーナーの応募", "Trainer applications"), short: t("応募", "Applications") },
      { key: "auto", label: t("自動のお知らせ", "Automated"), short: t("自動", "Auto") },
    ]
    : [
      { key: "all", label: t("すべて", "All"), short: t("すべて", "All") },
      { key: "english", label: t("英語のメール", "English emails"), short: t("英語", "English") },
      { key: "recruit", label: t("トレーナーの応募", "Trainer applications"), short: t("応募", "Applications") },
    ];
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const k of ["all", "people", "english", "recruit", "auto"] as MailInboxTab[]) c[k] = threads.filter((th) => inTab(th.flags, k)).length;
    return c;
  }, [threads]);
  const shown = threads.filter((th) => inTab(th.flags, tab));

  // 取り直し：押した時刻を ?r= に付けて開き直す（サーバーは、それより古い結果を取り直す）
  const refresh = () => start(() => router.replace(`/mail-inbox?r=${Date.now()}`));

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto pb-10 space-y-3">
      <PageTitle
        title={t("メールの受信箱", "Mail inbox")}
        sub={t("FIT STAGE に届いたメール（info@ 宛てなど）。直近14日・新しい順。見るだけの画面です", "Emails sent to FIT STAGE (info@ etc.). Last 14 days, newest first. Read-only")}
        right={
          <button
            type="button" onClick={refresh} disabled={pending}
            className="inline-flex items-center gap-1.5 border border-[var(--portal-navy)] bg-white px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50 disabled:opacity-60"
          >
            <RefreshCw size={14} className={pending ? "animate-spin" : undefined} />
            {pending ? t("読み込み中…", "Loading…") : t("更新", "Refresh")}
          </button>
        }
      />

      <p className="border border-[var(--portal-line)] bg-gold-50 px-3 py-2 text-xs text-gray-800 leading-relaxed">
        {reception
          ? t(
            "お客さまのメール（日本語・英語）・HPのフォームの通知・トレーナーの応募が出ます。自動のお知らせ（請求・セキュリティなど）は出ません。返信は Gmail から（この画面からは送れません）。ここで開いても、Gmail の未読は既読になりません。",
            "Shows customer emails (Japanese and English), HP form notifications and trainer applications. Automated notices (billing, security, etc.) are not shown. Reply from Gmail — you can't send from this screen. Opening a thread here does not mark it as read in Gmail.",
          )
          : isAdmin
          ? t(
            "スタッフ（管理者でない人）に見えるのは、英語のメールとトレーナーの応募だけです（「スタッフにも表示」の印のスレッド）。受付の担当（サム・野口）は、自動のお知らせ以外が全部見えます。この画面からは返信・削除できません。返信は今までどおり Gmail から。ここで開いても、Gmail の未読は既読になりません。",
            "Staff (non-admins) only see English emails and trainer applications (threads marked \"Staff can see\"). Sam and Noguchi (front desk) see everything except automated notices. You can't reply or delete here; reply from Gmail as usual. Opening a thread here does not mark it as read in Gmail.",
          )
          : t(
            "ここに出るのは、英語のメールとトレーナーの応募だけです。返信は代表に相談してください（この画面からは送れません）。",
            "Only English emails and trainer applications are shown here. Please talk to the owner about replies — you can't send from this screen.",
          )}
      </p>

      {failure ? (
        <p className="border border-amber-300 bg-amber-50 px-3 py-3 text-sm text-amber-900">{failureText(failure, t)}</p>
      ) : (
        <>
          <div className={tabsWrap}>
            {tabs.map((x) => (
              <button key={x.key} type="button" onClick={() => { setTab(x.key); setOpen(null); }} className={tabButton(tab === x.key, "sm")}>
                <span className="md:hidden">{x.short}</span>
                <span className="hidden md:inline">{x.label}</span>
                <span className={tabCount(tab === x.key)}>{counts[x.key] ?? 0}</span>
              </button>
            ))}
          </div>

          <p className="text-[11px] text-gray-500">
            {fetchedAt && t(`${jst(fetchedAt, lang, false)} に読み込み`, `Loaded at ${jst(fetchedAt, lang, false)}`)}
            {account && <> ・ {t("読んでいる Gmail：", "Gmail account: ")}{account}</>}
            {capped && <> ・ {t("メールが多いので、新しい80通だけ出しています", "Showing the newest 80 emails only")}</>}
            {inboxOnly && isAdmin && <> ・ {t("「すべてのメール」が見つからず、受信トレイだけを読んでいます（こちらの返信は出ません）", "\"All Mail\" was not found; reading the inbox only (our replies are not shown)")}</>}
          </p>

          {shown.length === 0 ? (
            <p className="text-sm text-gray-500 bg-white border border-[var(--portal-line)] px-4 py-6 text-center">
              {t("この14日に、ここに出るメールはありません。", "No emails to show for the last 14 days.")}
            </p>
          ) : (
            <ul className="bg-white border border-[var(--portal-line)] divide-y divide-[var(--portal-line)]">
              {shown.map((th) => {
                const isOpen = open === th.id;
                return (
                  <li key={th.id}>
                    <button
                      type="button" onClick={() => setOpen(isOpen ? null : th.id)} aria-expanded={isOpen}
                      className={cn("w-full text-left px-3 py-3 hover:bg-gray-50 transition", isOpen && "bg-gray-50")}
                    >
                      <span className="flex items-baseline gap-2">
                        <span className="font-bold text-gray-900 text-sm truncate min-w-0">
                          {th.flags.sentOnly && <span className="font-normal text-gray-500">{t("宛先：", "To: ")}</span>}
                          {th.who || t("（差出人なし）", "(no sender)")}
                        </span>
                        {th.messages.length > 1 && <span className="text-[11px] text-gray-500 flex-shrink-0">{th.messages.length}</span>}
                        <span className="ml-auto text-[11px] text-gray-500 tabular-nums whitespace-nowrap flex-shrink-0">{jst(th.lastAt, lang)}</span>
                      </span>
                      <span className="mt-0.5 flex items-start gap-2">
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm text-gray-900 break-words">{th.subject || t("（件名なし）", "(no subject)")}</span>
                          {!isOpen && <span className="block text-xs text-gray-500 mt-0.5 line-clamp-2 break-words">{th.snippet}</span>}
                        </span>
                        <ChevronDown size={16} className={cn("text-gray-400 flex-shrink-0 mt-0.5 transition-transform", isOpen && "rotate-180")} />
                      </span>
                      <span className="mt-1.5 block"><Badges thread={th} isAdmin={isAdmin} t={t} /></span>
                    </button>
                    {isOpen && (
                      <div className="px-3 pb-3 pt-1 space-y-2 bg-gray-50">
                        {th.messages.map((m) => <Message key={m.id} m={m} lang={lang} t={t} />)}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

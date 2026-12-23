"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, Lightbulb, Check, ExternalLink, Sparkles, RotateCcw, CircleCheck, Phone } from "lucide-react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Spinner } from "@/components/ui/spinner";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT, type Lang } from "@/lib/i18n";
import { parseTrialNote } from "@/lib/trial-note";
import type { TrialLesson } from "@/lib/trial-lessons-types";
import { buildConfirmMail, storeForTrial, hintsFromApplication, isPair, englishConfirmUrl } from "@/lib/trial-confirm-mail";
import { isOnsiteTrialPrice, isEnglishPriceOn } from "@/lib/commissions-types";
import { sendTrialConfirmMailAction, suggestTrialPersonalNoteAction } from "./actions";

/** お客様の「予約を確認しました」ボタン（lib/trial-confirm-token.ts）の状態 */
export interface TrialConfirmInfo {
  url?: string;               // メールに入れる確認ページのリンク（鍵が無ければ空）
  confirmedAt?: string;       // いまの日時の予約について、お客様が押した日時
  staleConfirmedAt?: string;  // 日時を変える前に押されていた（いまの日時は未確認）
}

const fmt = (iso: string, lang: Lang = "ja") =>
  new Date(iso).toLocaleString(lang === "en" ? "en-GB" : "ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tokyo" });

/** 一覧の「✓ 確認済」「未確認」の札。確定メールを送ったのに押されていない人は、前日に電話で確かめる */
export function ConfirmedBadge({ confirmState, sent }: { confirmState?: TrialConfirmInfo; sent: boolean }) {
  const en = useLang() === "en";
  if (confirmState?.confirmedAt) {
    return (
      <span title={en ? `The client tapped "I've confirmed my booking" on ${fmt(confirmState.confirmedAt, "en")}` : `お客様が ${fmt(confirmState.confirmedAt)} に「予約を確認しました」を押しました`}
        className="flex items-center gap-1 text-xs font-semibold px-2 py-1.5 rounded-lg border text-green-700 bg-green-50 border-green-300 whitespace-nowrap">
        <CircleCheck size={11} />{en ? "Confirmed" : "確認済"}
      </span>
    );
  }
  if (!sent || !confirmState?.url) return null;
  return (
    <span title={confirmState.staleConfirmedAt
      ? (en ? "Confirmed before the date/time was changed. The new date/time is not confirmed yet" : "日時を変える前に確認されていました。いまの日時はまだ確認されていません")
      : (en ? "The client hasn't tapped \"I've confirmed my booking\" in the email yet. Call them the day before" : "確定メールの「予約を確認しました」がまだ押されていません。前日に電話で確かめます")}
      className="flex items-center gap-1 text-xs font-medium px-2 py-1.5 rounded-lg border text-amber-700 bg-amber-50 border-amber-300 whitespace-nowrap">
      <Phone size={11} />{en ? "Not confirmed" : "未確認"}
    </span>
  );
}

/**
 * 体験レッスンの「ご予約確定」メールを送る画面（2026-11-14〜）。
 * 名前・日時・店舗・担当は予約から自動で入る。お客様の申込内容に合わせた「ひとこと」も
 * 開いたときに自動で下書きが入る（AIで作文。lib/trial-personal-note.ts）。下の目印を見ながら直せる。
 * 本文はそのまま直接直すこともできる。
 */
export function ConfirmMailSheet({ lesson, email, englishPriceFrom, storeName, mailFrom, sent, confirmState, onClose }: {
  lesson: TrialLesson;
  email?: string;
  /** お客さまの「英語の料金を使い始める日」（顧客マスタ。2026-12-18〜） */
  englishPriceFrom?: string | null;
  storeName?: string;          // 店舗マスタの名前（予約に店舗が入っているとき）
  mailFrom: string | null;     // 送信元の Gmail（未設定なら Gmail で開く）
  sent?: { at: string; by?: string };
  confirmState?: TrialConfirmInfo;
  onClose: () => void;
}) {
  const router = useRouter();
  const lang = useLang();
  const tt = makeT(lang);
  const { locked, run } = useSubmitLock();
  const items = useMemo(() => parseTrialNote(lesson.note).items, [lesson.note]);
  const get = (l: string) => items.find((x) => x.label === l)?.value;
  const store = storeForTrial(lesson.deliveryMode, storeName, get("希望店舗"), lesson.location);
  const onsitePrice = isOnsiteTrialPrice(lesson);
  const englishPrice = onsitePrice && isEnglishPriceOn({ englishPriceFrom }, lesson.scheduledAt);
  const hints = useMemo(() => hintsFromApplication(items, { onsitePrice, englishPrice }), [items, onsitePrice, englishPrice]);

  const [to, setTo] = useState(email ?? "");
  // メールの言語（2026-12-20 尚樹「英語のお客様には英語で送って」）。顧客に「英語の料金を使い始める日」が入っていれば英語から始め、ここで切り替えられる
  const [mailLang, setMailLang] = useState<"ja" | "en">(englishPriceFrom ? "en" : "ja");
  const mailLangRef = useRef(mailLang);
  const [personalNote, setPersonalNote] = useState("");
  // ひとことの下書き：開いたときに1回作る。作っている間に手で書き始めたら上書きしない
  const [noteLoading, setNoteLoading] = useState(true);
  const [noteBy, setNoteBy] = useState<"ai" | "template" | null>(null);
  const typedRef = useRef(false);
  const suggest = useRef(async (force: boolean) => {
    setNoteLoading(true);
    try {
      const r = await suggestTrialPersonalNoteAction(lesson.id, mailLangRef.current);
      if (r.ok && (force || !typedRef.current)) { setPersonalNote(r.text); setNoteBy(r.text ? r.by : null); typedRef.current = false; }
    } catch { /* 下書きが作れなくても、空欄のまま手で書ける */ }
    setNoteLoading(false);
  });
  useEffect(() => { void suggest.current(false); }, []);
  const base = buildConfirmMail({
    customerName: lesson.customerName,
    scheduledAt: lesson.scheduledAt,
    store,
    placeText: store ? undefined : lesson.location,
    trainerName: lesson.trainerMemberName,
    pair: isPair(get("利用人数")) || !!lesson.pairCustomerId,
    onsitePrice,
    englishPrice,
    onsite: lesson.deliveryMode === "onsite",
    personalNote,
    confirmUrl: mailLang === "en" ? englishConfirmUrl(confirmState?.url) : confirmState?.url,
    english: mailLang === "en",
  });
  const [subject, setSubject] = useState(base.subject);
  /** 言語を切り替える：件名・本文を作り直し、ひとことの下書きもその言語で作り直す */
  function switchLang(next: "ja" | "en") {
    if (next === mailLang) return;
    if ((editedBody !== null || typedRef.current) && !confirm(tt("書いた内容を消して、言語を切り替えますか？", "Clear what you wrote and switch the language?"))) return;
    mailLangRef.current = next;
    setMailLang(next);
    setEditedBody(null);
    setPersonalNote("");
    typedRef.current = false;
    setSubject(buildConfirmMail({
      customerName: lesson.customerName, scheduledAt: lesson.scheduledAt, store,
      placeText: store ? undefined : lesson.location, english: next === "en",
    }).subject);
    void suggest.current(true);
  }
  // 本文を手で直したら、それ以降は「ひとこと」を変えても上書きしない
  const [editedBody, setEditedBody] = useState<string | null>(null);
  const body = editedBody ?? base.body;
  const [error, setError] = useState<string | null>(null);
  // 開いた時点の時刻で過去かどうかを見る（描画のたびに時刻を読まない）
  const [openedAt] = useState(() => Date.now());
  const [done, setDone] = useState<string | null>(null);

  const warnings: string[] = [];
  if (!lesson.trainerMemberName) warnings.push(tt("担当トレーナーが未設定です（本文に担当の行が入りません）", "No trainer set (the trainer line won't be in the email)"));
  if (!store && !lesson.location) warnings.push(tt("店舗・場所が分かりません。本文の「場所」を書き換えてください", "Studio / location unknown. Please edit the 場所 (location) line in the email"));
  if (new Date(lesson.scheduledAt).getTime() < openedAt) warnings.push(tt("日時が過去になっています。予約の日時を確認してください", "The date/time is in the past. Please check the booking"));
  if (!confirmState?.url) warnings.push(tt("「予約を確認しました」ボタンのリンクが作れません（Vercel に CRON_SECRET がありません）。ボタン無しで送ります", "Can't make the \"confirm booking\" button link (CRON_SECRET missing on Vercel). The email will be sent without it"));
  else if (editedBody !== null && !editedBody.includes(confirmState.url)) warnings.push(tt("本文から「予約を確認しました」のリンクが消えています。お客様が確認ボタンを押せません", "The \"confirm booking\" link was removed from the email. The client can't confirm"));

  async function send() {
    setError(null);
    await run(async () => {
      let r = await sendTrialConfirmMailAction(lesson.id, { to, subject, body });
      // 10分以内に送っていたら確認してから送り直す（ロックの中で続けて呼ぶ）
      if (!r.ok && r.duplicate && confirm(r.error)) {
        r = await sendTrialConfirmMailAction(lesson.id, { to, subject, body }, { force: true });
      }
      if (r.ok) { setDone(r.to); router.refresh(); return; }
      if (!r.duplicate) setError(r.error);
    });
  }

  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const label = "block text-xs font-semibold text-gray-500 mb-1";
  const input = "w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:border-blue-400";

  if (done) return (
    <BottomSheet title={tt("確定メールを送りました", "Confirmation email sent")} onClose={onClose}>
      <div className="flex items-start gap-2 text-sm text-gray-700">
        <Check size={18} className="text-green-600 flex-shrink-0 mt-0.5" />
        <p>{lang === "en" ? `Sent to ${lesson.customerName} (${done}). It is also in Gmail's Sent folder.` : `${lesson.customerName} 様（${done}）へ送りました。Gmail の「送信済み」にも残っています。`}</p>
      </div>
      <button onClick={onClose} className="mt-4 w-full rounded-xl bg-gray-900 text-white text-sm font-semibold py-2.5">{tt("閉じる", "Close")}</button>
    </BottomSheet>
  );

  return (
    <BottomSheet title={`${tt("確定メール", "Confirmation email")} — ${lesson.customerName}`} onClose={onClose} scrollable>
      <div className="space-y-4">
        {sent && (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            {lang === "en" ? (
              <>Already sent{sent.by ? ` by ${sent.by}` : ""} on {fmt(sent.at, "en")}. You can send it again, e.g. after changing the date.</>
            ) : (
              <>
            {new Date(sent.at).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tokyo" })}
            {sent.by ? `に${sent.by}さんが` : "に"}送信済みです。日時を変えたときなどは、もう一度送れます。
              </>
            )}
          </p>
        )}
        {confirmState?.confirmedAt && (
          <p className="flex items-center gap-1.5 text-xs text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
            <CircleCheck size={13} />{lang === "en" ? `The client confirmed the booking on ${fmt(confirmState.confirmedAt, "en")}.` : `お客様が ${fmt(confirmState.confirmedAt)} に「予約を確認しました」を押しています。`}
          </p>
        )}
        {warnings.map((w) => (
          <p key={w} className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{w}</p>
        ))}

        <div>
          <label className={label}>{tt("メールの言語", "Email language")}</label>
          <div className="flex gap-1.5 max-w-xs" role="group" aria-label={tt("メールの言語", "Email language")}>
            {(["ja", "en"] as const).map((l) => (
              <button key={l} type="button" onClick={() => switchLang(l)} aria-pressed={mailLang === l}
                className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition ${mailLang === l ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-600 border-gray-200"}`}>
                {l === "ja" ? "日本語" : "English"}
              </button>
            ))}
          </div>
          <p className="text-xs text-gray-400 mt-1">
            {englishPriceFrom
              ? tt("英語のお客さまなので、英語から始めています。", "This client is set as English-speaking, so English is selected.")
              : tt("英語のお客さまには English を選んでください（顧客の「英語で受けるお客さま」を入れると、次から最初から English になります）。", "For English-speaking clients, choose English (set \"English-speaking client\" on the client to make it the default).")}
            {mailLang === "en" && tt(" 担当トレーナーの名前が日本語のときは、本文で英語の表記に直してください。", " If the trainer's name is in Japanese, change it to English in the email text.")}
          </p>
        </div>

        <div>
          <label className={label}>{tt("宛先", "To")}</label>
          <input type="email" value={to} onChange={(e) => setTo(e.target.value)} className={input} placeholder={tt("お客様のメールアドレス", "Client's email")} />
        </div>

        {hints.length > 0 && (
          <div className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-2.5">
            <p className="flex items-center gap-1 text-xs font-semibold text-blue-700 mb-1"><Lightbulb size={13} />{tt("申込内容から、一言足すとよさそうなこと", "Ideas for a personal line, based on the booking")}</p>
            <ul className="space-y-1">
              {hints.map((h) => <li key={h} className="text-xs text-blue-900 leading-relaxed">・{h}</li>)}
            </ul>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-gray-500">{tt("ひとこと（お客様に合わせた下書き・直せます）", "Personal line (draft for this client, editable)")}</label>
            <button type="button" disabled={noteLoading || editedBody !== null}
              onClick={() => { if (!typedRef.current || confirm(tt("書いた内容を消して、下書きを作り直しますか？", "Clear what you wrote and make a new draft?"))) void suggest.current(true); }}
              className="flex items-center gap-1 text-xs text-blue-600 disabled:text-gray-300">
              {noteLoading ? <Spinner size={11} /> : <RotateCcw size={11} />}{noteLoading ? tt("作成中...", "Writing...") : tt("作り直す", "Redo")}
            </button>
          </div>
          <textarea
            value={personalNote}
            onChange={(e) => { typedRef.current = true; setPersonalNote(e.target.value); }}
            disabled={editedBody !== null}
            rows={3}
            className={input}
            placeholder={noteLoading ? tt("お客様の申込内容から下書きを作っています…", "Making a draft from the booking…") : tt("例：来年6月の結婚式に向けて、ドレスを綺麗に着こなせるお身体づくりを、一緒に考えさせていただきます。", "e.g. a short line in Japanese about the client's goal")}
          />
          {noteBy && !noteLoading && (
            <p className="flex items-center gap-1 text-xs text-gray-400 mt-1">
              <Sparkles size={11} />{noteBy === "ai" ? tt("申込内容からAIが作った下書きです。読んでから送ってください。", "AI draft based on the booking. Please read it before sending.") : tt("決まった言い回しの下書きです。必要なら直してください。", "Standard wording. Edit if needed.")}
            </p>
          )}
          {editedBody !== null && (
            <p className="text-xs text-gray-400 mt-1">
              {tt("本文を直接直したので、ひとことは本文の中で直してください。", "You edited the email text, so change the personal line there.")}
              <button type="button" onClick={() => setEditedBody(null)} className="text-blue-600 underline ml-1">{tt("本文を元に戻す", "Reset email text")}</button>
            </p>
          )}
        </div>

        <div>
          <label className={label}>{tt("件名", "Subject")}</label>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} className={input} />
        </div>

        <div>
          <label className={label}>{tt("本文（そのまま直せます）", "Email text (editable)")}</label>
          <textarea value={body} onChange={(e) => setEditedBody(e.target.value)} rows={16} className={`${input} font-mono text-[13px] leading-relaxed`} />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        {mailFrom ? (
          <>
            <button onClick={send} disabled={locked}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold py-3 disabled:opacity-60">
              {locked ? <Spinner size={14} /> : <Mail size={15} />}{locked ? tt("送信中...", "Sending...") : tt("この内容で送信する", "Send this email")}
            </button>
            <p className="text-xs text-gray-400 text-center">{tt("送信元：", "From: ")}{mailFrom}</p>
          </>
        ) : (
          <>
            <a href={gmailUrl} target="_blank" rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white text-sm font-semibold py-3">
              <ExternalLink size={15} />{tt("Gmail で開いて送る", "Open in Gmail to send")}
            </a>
            <p className="text-xs text-gray-400 text-center">{tt("ポータルからの送信設定がまだないため、Gmail の作成画面に内容を入れて開きます。", "Sending from the portal isn't set up yet, so this opens Gmail with the email filled in.")}</p>
          </>
        )}
      </div>
    </BottomSheet>
  );
}

"use client";

import { useState, useRef, useEffect } from "react";
import {
  Send, Bot, Loader2, BarChart3, Users, Dumbbell, PiggyBank, History, Building2,
  Sparkles, RotateCcw, ArrowLeft,
} from "lucide-react";
import Link from "next/link";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT } from "@/lib/i18n";

type TextPart = { kind: "text"; text: string };
type ToolPart = { kind: "tool"; name: string; hint?: string };
type MessagePart = TextPart | ToolPart;
type Message = { role: "user" | "assistant"; parts: MessagePart[] };

const TOOL_LABELS: Record<string, string> = {
  get_business_summary: "経営サマリーを集計",
  get_monthly_trend: "月ごとの推移を集計",
  list_customers: "顧客を検索",
  get_customer: "顧客詳細を取得",
  list_lessons: "レッスンを集計",
  get_venue_summary: "店舗・会場ごとに集計",
  get_trial_summary: "体験レッスンを集計",
  get_commissions: "歩合を集計",
  list_members: "担当者を取得",
  get_member_activity: "担当者の稼働を集計",
  get_activity_logs: "操作ログを確認",
  list_session_passes: "回数券を確認",
  list_customer_plans: "月プランを確認",
  get_follow_ups: "声かけ候補を確認",
  get_sales_targets: "ホテル営業を確認",
  list_tasks: "やることを確認",
};
/** 道具の進み具合の英語（2026-12-05 英語切り替え） */
const TOOL_LABELS_EN: Record<string, string> = {
  get_business_summary: "Summing up the business",
  get_monthly_trend: "Checking the monthly trend",
  list_customers: "Searching clients",
  get_customer: "Getting client details",
  list_lessons: "Counting lessons",
  get_venue_summary: "Summing up by studio / venue",
  get_trial_summary: "Counting trials",
  get_commissions: "Calculating commission",
  list_members: "Getting staff",
  get_member_activity: "Checking staff activity",
  get_activity_logs: "Checking the activity log",
  list_session_passes: "Checking session passes",
  list_customer_plans: "Checking monthly plans",
  get_follow_ups: "Checking clients to reach out to",
  get_sales_targets: "Checking hotel sales",
  list_tasks: "Checking to-dos",
};
const TOOL_ICONS: Record<string, React.ReactNode> = {
  get_business_summary: <BarChart3 size={12} />,
  get_monthly_trend: <BarChart3 size={12} />,
  list_customers: <Users size={12} />,
  get_customer: <Users size={12} />,
  list_lessons: <Dumbbell size={12} />,
  get_venue_summary: <Building2 size={12} />,
  get_trial_summary: <Dumbbell size={12} />,
  get_commissions: <PiggyBank size={12} />,
  list_members: <Users size={12} />,
  get_member_activity: <History size={12} />,
  get_activity_logs: <History size={12} />,
  list_session_passes: <PiggyBank size={12} />,
  list_customer_plans: <PiggyBank size={12} />,
  get_follow_ups: <Users size={12} />,
  get_sales_targets: <Building2 size={12} />,
  list_tasks: <History size={12} />,
};

/** 道具に渡した条件を、チップに添える短い文字にする（「2026-10」「坂根」「江坂」など） */
function toolHint(input: unknown): string | undefined {
  if (!input || typeof input !== "object") return undefined;
  const i = input as Record<string, unknown>;
  const s = (k: string) => (typeof i[k] === "string" && (i[k] as string).trim() ? (i[k] as string).trim() : undefined);
  const period = s("from") || s("to") ? `${s("from") ?? ""}〜${s("to") ?? ""}` : s("month") || s("createdMonth");
  const who = s("name") || s("trainer") || s("member") || s("customer") || s("query") || s("sales") || s("assignee");
  const where = s("venue");
  return [period, who, where].filter(Boolean).join(" / ") || undefined;
}

// 押すとそのまま質問として送る。英語の画面では英語の質問を送る
const ADMIN_SUGGESTIONS = [
  { icon: <BarChart3 size={14} />, text: "今月の売上・利益は？先月と比べてどう？", en: "Sales and profit this month? How does it compare to last month?" },
  { icon: <Building2 size={14} />, text: "先月の店舗ごとのレッスン数と売上は？", en: "Lessons and sales by studio last month?" },
  { icon: <Dumbbell size={14} />, text: "今月の体験の成約率と、どこから来てるか", en: "Trial sign-up rate this month, and where trials come from" },
  { icon: <Users size={14} />, text: "声をかけたほうがいいお客さんは？", en: "Which clients should we reach out to?" },
  { icon: <PiggyBank size={14} />, text: "今月のトレーナー別の歩合は？", en: "Commission by trainer this month?" },
];
const STAFF_SUGGESTIONS = [
  { icon: <Dumbbell size={14} />, text: "今月の自分のレッスン数、店舗ごとに", en: "My lessons this month, by studio" },
  { icon: <Users size={14} />, text: "声をかけたほうがいいお客さんは？", en: "Which clients should I reach out to?" },
  { icon: <BarChart3 size={14} />, text: "今月の体験の成約率は？", en: "Trial sign-up rate this month?" },
  { icon: <PiggyBank size={14} />, text: "今月の自分の歩合はいくら？", en: "How much is my commission this month?" },
  { icon: <Building2 size={14} />, text: "ホテル営業、期日が過ぎてるのは？", en: "Which hotel sales items are overdue?" },
];

function ToolChip({ name, hint, loading }: { name: string; hint?: string; loading?: boolean }) {
  const en = useLang() === "en";
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-lg font-medium bg-slate-100 text-slate-600 max-w-full">
      {loading ? <Loader2 size={11} className="animate-spin flex-shrink-0" /> : <span className="flex-shrink-0">{TOOL_ICONS[name] ?? <Building2 size={12} />}</span>}
      <span className="truncate">{(en ? TOOL_LABELS_EN[name] : TOOL_LABELS[name]) ?? name}{hint ? <span className="text-slate-400 font-normal">{en ? ` (${hint})` : `（${hint}）`}</span> : null}</span>
    </span>
  );
}

function AssistantBubble({ parts, streaming }: { parts: MessagePart[]; streaming?: boolean }) {
  const textParts = parts.filter((p): p is TextPart => p.kind === "text");
  const toolParts = parts.filter((p): p is ToolPart => p.kind === "tool");
  const fullText = textParts.map((p) => p.text.trim()).filter(Boolean).join("\n\n");
  const tt = makeT(useLang());
  return (
    <div className="flex gap-2.5">
      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center flex-shrink-0 mt-0.5 shadow-sm">
        <Bot size={16} className="text-white" />
      </div>
      <div className="flex-1 space-y-2 min-w-0 pt-0.5">
        {toolParts.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {toolParts.map((t, i) => (
              <ToolChip key={i} name={t.name} hint={t.hint} loading={streaming && i === toolParts.length - 1 && parts[parts.length - 1]?.kind === "tool"} />
            ))}
          </div>
        )}
        {fullText && (
          <div className="bg-white border border-gray-200 rounded-2xl rounded-tl-sm px-4 py-3 text-sm text-gray-800 shadow-sm [&_.markdown]:text-sm [&_table]:text-xs">
            <MarkdownRenderer content={fullText} />
          </div>
        )}
        {streaming && !fullText && toolParts.length === 0 && (
          <div className="flex items-center gap-2 text-sm text-gray-400 py-1">
            <Loader2 size={14} className="animate-spin" /> {tt("考え中…", "Thinking…")}
          </div>
        )}
      </div>
    </div>
  );
}

export function AssistantClient({ isAdmin, userName }: { isAdmin: boolean; userName: string }) {
  const SUGGESTIONS = isAdmin ? ADMIN_SUGGESTIONS : STAFF_SUGGESTIONS;
  const lang = useLang();
  const tt = makeT(lang);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  // テキストエリアの高さ自動調整
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 140) + "px";
  }, [input]);

  async function streamResponse(res: Response) {
    if (!res.body) return;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const event = JSON.parse(line);
          setMessages((prev) => {
            const msgs = [...prev];
            const last = { ...msgs[msgs.length - 1], parts: [...msgs[msgs.length - 1].parts] };
            if (event.type === "text") {
              const lp = last.parts[last.parts.length - 1];
              if (lp?.kind === "text") last.parts[last.parts.length - 1] = { kind: "text", text: lp.text + event.text };
              else last.parts.push({ kind: "text", text: event.text });
            } else if (event.type === "tool") {
              last.parts.push({ kind: "tool", name: event.name, hint: toolHint(event.input) });
            } else if (event.type === "error") {
              last.parts.push({ kind: "text", text: tt(`⚠️ エラー: ${event.message}`, `⚠️ Error: ${event.message}`) });
            }
            msgs[msgs.length - 1] = last;
            return msgs;
          });
        } catch { /* ignore */ }
      }
    }
  }

  async function submit(preset?: string) {
    const text = (preset ?? input).trim();
    if (!text || loading) return;
    setInput("");

    const updated: Message[] = [...messages, { role: "user", parts: [{ kind: "text", text }] }];
    setMessages([...updated, { role: "assistant", parts: [] }]);
    setLoading(true);

    const apiMessages = updated.map((m) => ({
      role: m.role,
      content: m.parts.filter((p): p is TextPart => p.kind === "text").map((p) => p.text).join(""),
    }));

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: apiMessages }),
      });
      if (!res.body) throw new Error("No response body");
      await streamResponse(res);
    } catch (e) {
      setMessages((prev) => {
        const msgs = [...prev];
        msgs[msgs.length - 1].parts.push({ kind: "text", text: tt(`⚠️ エラーが発生しました: ${String(e)}`, `⚠️ Something went wrong: ${String(e)}`) });
        return msgs;
      });
    } finally {
      setLoading(false);
    }
  }

  const empty = messages.length === 0;

  return (
    // ビューポートに固定。下端をbottom-0に固定するので、高さ計算のズレで入力欄が見切れない。
    // モバイル: 共通ヘッダー(z-30, 約52px)の下から。デスクトップ: サイドバー(w-60)の右側。
    <div className="fixed top-[3.25rem] md:top-0 inset-x-0 bottom-0 md:left-60 z-20 flex flex-col bg-gray-50">
      {/* ヘッダー */}
      <div className="flex-shrink-0 flex items-center gap-2 px-4 py-2.5 bg-white border-b border-gray-200">
        <Link href="/dashboard" className="md:hidden p-1 -ml-1 text-gray-400 hover:text-gray-700" aria-label={tt("戻る", "Back")}>
          <ArrowLeft size={18} />
        </Link>
        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center flex-shrink-0">
          <Sparkles size={15} className="text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-gray-900 leading-tight">{tt("データアシスタント", "Data assistant")}</p>
          <p className="text-[11px] text-gray-400 leading-tight">{isAdmin
            ? tt("売上・利益・顧客・歩合などをデータから回答（閲覧専用）", "Answers about sales, profit, clients, commission and more from the data (read-only)")
            : tt(`${userName ? userName + "さん" : "スタッフ"}向け。レッスン・顧客・体験・自分の歩合をデータから回答（閲覧専用）`,
                `${userName ? `For ${userName}. ` : ""}Answers about lessons, clients, trials and your commission from the data (read-only)`)}</p>
        </div>
        {!empty && (
          <button
            onClick={() => setMessages([])}
            disabled={loading}
            className="flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-800 px-2.5 py-1.5 rounded-lg hover:bg-gray-100 transition disabled:opacity-40"
          >
            <RotateCcw size={13} /> <span className="hidden sm:inline">{tt("リセット", "Reset")}</span>
          </button>
        )}
      </div>

      {/* メッセージ */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto min-h-0">
        {empty ? (
          <div className="h-full flex flex-col items-center justify-center px-6 text-center">
            <div className="w-16 h-16 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-2xl flex items-center justify-center mb-4 shadow-lg shadow-blue-200">
              <Bot size={32} className="text-white" />
            </div>
            <p className="text-lg font-bold text-gray-900">{tt("何でも聞いてください", "Ask me anything")}</p>
            <p className="text-sm text-gray-500 mt-1.5 max-w-xs">{isAdmin
              ? tt("売上・利益・店舗別・体験の成約・顧客・回数券・歩合・ホテル営業・やること・操作ログを、最新データから集計して答えます。", "Sales, profit, by studio, trial sign-ups, clients, session passes, commission, hotel sales, to-dos and the activity log, from the latest data.")
              : tt("レッスン数・店舗別・体験の成約・お客様の状況・回数券の残り・自分の歩合・ホテル営業・やることを、最新データから集計して答えます。", "Lesson counts, by studio, trial sign-ups, client status, sessions left on passes, your commission, hotel sales and to-dos, from the latest data.")}</p>
            <div className="mt-6 w-full max-w-md grid gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s.text}
                  onClick={() => submit(lang === "en" ? s.en : s.text)}
                  className="flex items-center gap-3 text-left text-sm text-gray-700 bg-white border border-gray-200 rounded-xl px-4 py-3 hover:border-blue-300 hover:shadow-sm transition"
                >
                  <span className="text-blue-500 flex-shrink-0">{s.icon}</span>
                  {lang === "en" ? s.en : s.text}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-2xl mx-auto px-4 py-5 space-y-5">
            {messages.map((msg, i) =>
              msg.role === "user" ? (
                <div key={i} className="flex justify-end">
                  <div className="bg-blue-600 text-white rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm whitespace-pre-wrap max-w-[85%] shadow-sm">
                    {msg.parts.filter((p): p is TextPart => p.kind === "text").map((p) => p.text).join("")}
                  </div>
                </div>
              ) : (
                <AssistantBubble key={i} parts={msg.parts} streaming={loading && i === messages.length - 1} />
              )
            )}
          </div>
        )}
      </div>

      {/* 入力（下端のセーフエリア＝ホームインジケータに被らないよう余白を確保） */}
      <div className="flex-shrink-0 border-t border-gray-200 bg-white px-3 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] md:px-4 md:pb-3">
        <div className="max-w-2xl mx-auto">
          <div className="flex items-end gap-2 bg-gray-50 border border-gray-200 rounded-2xl px-3 py-2 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100 transition">
            <textarea
              ref={taRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={tt("データについて質問する…", "Ask about the data…")}
              rows={1}
              disabled={loading}
              className="flex-1 resize-none bg-transparent py-1.5 text-sm focus:outline-none disabled:opacity-50 max-h-[140px]"
            />
            <button
              onClick={() => submit()}
              disabled={!input.trim() || loading}
              className="w-8 h-8 mb-0.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white rounded-lg flex items-center justify-center flex-shrink-0 transition"
              aria-label={tt("送信", "Send")}
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

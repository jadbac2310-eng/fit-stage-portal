import { Users, Info } from "lucide-react";
import Link from "next/link";
import { getCurrentMember, getMembers } from "@/lib/members";
import { cn } from "@/lib/cn";
import {
  starTypeOf, monthPhase, yearCycle, monthCycle, relationPhase, nextBigDecline,
  PHASE_KIND, type Phase, type StarType,
} from "@/lib/rokusei";
import { PHASE_TEXT, starText, phaseBadge } from "@/lib/rokusei-content";
import { starToday, jstYmd } from "@/lib/fortune-of-day";
import { BirthForm } from "./birth-form";
import { PageTitle } from "@/components/ui/page-title";
import { getLang } from "@/lib/i18n-server";
import { makeT, monthLabel, type T } from "@/lib/i18n";

export const dynamic = "force-dynamic";

/**
 * 今日の一手。六星占術の考え方をもとに、自分の星・今日／今月／今年の運気・今日の一手（やること1つ）を出す。
 *
 * 軽さ優先：計算は全部この場で（lib/rokusei.ts）、外部APIもAIも使わない。
 * 文章は lib/rokusei-content.ts。前向きに・行動に結びつけて書く決まりはそちらに。
 */
export default async function FortunePage() {
  const me = await getCurrentMember();
  if (!me) return null;
  const now = new Date().getTime();
  const { y, m } = jstYmd(now);

  const members = await getMembers();
  const lang = await getLang();
  const tr = makeT(lang);
  const en = lang === "en";

  if (!me.birthDate) {
    // 生年月日が無いと何も出せない。入口であることが一目で分かるように、ここで止める
    return (
      <div className="p-4 md:p-6 max-w-2xl mx-auto">
        <Header tr={tr} />
        <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-5 mb-4 shadow-md">
          <p className="text-[11px] tracking-widest text-indigo-200">{tr("はじめに", "Getting started")}</p>
          <p className="text-xl font-bold mt-1">{tr("🔒 生年月日を入れないと、今日の一手は見られません", "🔒 Enter your date of birth to see today's move")}</p>
          <p className="text-sm text-indigo-100 mt-2 leading-relaxed">
            {tr(`生まれた日から星が決まるので、生年月日が無いと何も計算できません。入れるのは1回だけ。${me.name}さん本人だけが入れられます。`,
              `Your star comes from your date of birth, so nothing can be calculated without it. You only enter it once, and only you (${me.name}) can enter it.`)}
          </p>
          <ul className="text-sm text-white/90 mt-3 space-y-1">
            <li>{tr("・あなたの星（12タイプ）と持ち味、FIT STAGE での活かし方", "• Your star (12 types), your strengths, and how to use them at FIT STAGE")}</li>
            <li>{tr("・今日／今月／今年の運気と、「今日の一手」（やること1つ）", "• Your luck today / this month / this year, and \"today's move\" (one thing to do)")}</li>
            <li>{tr("・チームの星との相性", "• How you match with the team's stars")}</li>
            <li>{tr("・ダッシュボードの「運勢」も、あなた専用に変わります", "• The \"Fortune\" on the dashboard becomes personal to you (Japanese mode)")}</li>
          </ul>
          <div className="mt-4 rounded-xl bg-white/95 text-gray-900 p-3">
            <p className="text-xs font-bold text-gray-700 mb-2">{tr("生年月日を入れる", "Enter your date of birth")}</p>
            <BirthForm />
          </div>
          <p className="text-[11px] text-indigo-200 mt-3">{tr("他の人に見えるのは星と運気だけで、生年月日そのものは見えません（管理者の担当者マスタを除く）。", "Others only see your star and luck, not your date of birth (except admins, in the staff master).")}</p>
        </div>
        <SkepticNote tr={tr} />
        <About tr={tr} />
      </div>
    );
  }

  const st = starToday(me.birthDate, me.id, now)!;
  const t = st.type;
  const text = starText(t.star, t.polarity);
  const monthText = PHASE_TEXT[st.month];
  const yearText = PHASE_TEXT[st.year];
  const decline = nextBigDecline(t, y);
  const inDecline = y >= decline.from && y <= decline.to;

  // チーム：生年月日が入っている人（自分以外）
  const team = members
    .filter((x) => x.id !== me.id && x.birthDate)
    .map((x) => ({ m: x, type: starTypeOf(x.birthDate!) }))
    .filter((x): x is { m: typeof x.m; type: StarType } => !!x.type);

  return (
    <div className="p-4 md:p-6 max-w-2xl mx-auto">
      <Header tr={tr} />
      {/* 星まわりの文は日本語だけ（lib/rokusei-content.ts）。英語の画面では、そのことを先に知らせる */}
      {en && (
        <p className="mb-4 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-800 leading-relaxed">
          The readings on this page come from a Japanese calendar system and are written in Japanese only. Your daily fortune in English is on the dashboard.
        </p>
      )}

      {/* 自分の星 */}
      <section className="rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-5 mb-4 shadow-md">
        <p className="text-[11px] tracking-widest text-indigo-200">{tr(`${me.name}さんの星`, `${me.name}'s star`)}</p>
        <p className="text-2xl font-bold mt-1">
          {t.label}
          {t.reigo && <span className="ml-2 text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 align-middle">{tr("霊合星人", "Reigo star")}</span>}
        </p>
        <p className="text-sm text-indigo-100 mt-0.5">{text.catch}</p>
        <p className="text-sm text-white/90 mt-3 leading-relaxed">{text.traits}</p>
        <p className="text-sm text-white/90 mt-1.5 leading-relaxed"><span className="text-indigo-200">{tr("FIT STAGEでは：", "At FIT STAGE: ")}</span>{text.work}</p>
        {me.isAdmin && (
          <p className="text-sm text-white/90 mt-1.5 leading-relaxed"><span className="text-indigo-200">{tr("リーダーとして：", "As a leader: ")}</span>{text.lead}</p>
        )}
        <p className="text-xs text-indigo-200 mt-2 leading-relaxed">{text.note}</p>
      </section>

      {/* 今日 */}
      <section className="rounded-2xl border border-gray-200 bg-white p-4 mb-4">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold tracking-widest text-gray-400">{tr("今日", "Today")} {m}/{jstYmd(now).d}</p>
          {st.badge && <Badge phase={st.today} />}
        </div>
        <p className="text-xl font-bold text-gray-900 mt-1">
          <span className="mr-1.5">{st.emoji}</span>{st.today}<span className="text-sm font-semibold text-gray-500 ml-2">{st.name}</span>
        </p>
        <p className="text-sm text-gray-700 mt-1">{st.summary}</p>
        <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5">
          <p className="text-[11px] font-bold text-amber-700">{tr("今日の一手", "Today's move")}</p>
          <p className="text-sm font-semibold text-gray-900 mt-0.5">{st.tip}</p>
        </div>
      </section>

      {/* 今月・今年 */}
      <section className="grid gap-3 md:grid-cols-2 mb-4">
        <PhaseCard title={tr(`今月（${m}月）`, `This month (${monthLabel("en", y, m)})`)} phase={st.month} text={monthText} lines={[[tr("仕事", "Work"), monthText.work], [tr("お客様", "Clients"), monthText.customer], [tr("自分", "You"), monthText.self]]} />
        <PhaseCard title={tr(`今年（${y}年）`, `This year (${y})`)} phase={st.year} text={yearText} lines={[[tr("ざっくり", "Overview"), yearText.summary]]}
          footer={inDecline
            ? tr(`${decline.from}〜${decline.to}年は充電期。足元を固めるほど ${decline.to + 1}年からの春が大きくなります`,
                `${decline.from}–${decline.to} is a recharge period. The stronger your base, the bigger your spring from ${decline.to + 1}.`)
            : tr(`次の充電期は ${decline.from}〜${decline.to}年。それまでに積み上げる`,
                `Next recharge period: ${decline.from}–${decline.to}. Build up until then.`)} />
      </section>

      {/* 1年の流れ */}
      <section className="rounded-2xl border border-gray-200 bg-white p-4 mb-4">
        <p className="text-xs font-bold text-gray-700 mb-2">{tr("1年の流れ（毎年同じ）", "Your year (same every year)")}</p>
        <div className="grid grid-cols-6 gap-1.5">
          {monthCycle(t).map(({ month, phase }) => (
            <Chip key={month} label={en ? new Date(2000, month - 1, 1).toLocaleDateString("en-US", { month: "short" }) : `${month}月`} phase={phase} active={month === m} />
          ))}
        </div>
        <p className="text-xs font-bold text-gray-700 mt-4 mb-2">{tr("12年の流れ", "Your 12-year cycle")}</p>
        <div className="grid grid-cols-6 gap-1.5">
          {yearCycle(t, y - 1).map(({ year, phase }) => (
            <Chip key={year} label={`${year}`} phase={phase} active={year === y} />
          ))}
        </div>
        <p className="text-[11px] text-gray-400 mt-2">{tr("🌱🌿🌸 春（伸びる）・🍵🏆🌪️ 夏（勝負と揺れ）・🤝💰⚓ 秋（実り）・🌙❄️🍂 冬（充電）", "🌱🌿🌸 Spring (growth) · 🍵🏆🌪️ Summer (go for it, ups and downs) · 🤝💰⚓ Autumn (harvest) · 🌙❄️🍂 Winter (recharge)")}</p>
      </section>

      {/* チーム */}
      <section className="rounded-2xl border border-gray-200 bg-white p-4 mb-4">
        <div className="flex items-center gap-1.5 mb-2">
          <Users size={14} className="text-blue-600" />
          <p className="text-xs font-bold text-gray-700">{tr("チームの星", "Team stars")}</p>
        </div>
        {team.length === 0 ? (
          <p className="text-xs text-gray-400">{tr("まだ誰も生年月日を入れていません。入れた人からここに並びます。", "No one has entered their date of birth yet. People will appear here once they do.")}</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {team.map(({ m: x, type }) => {
              const mp = monthPhase(type, m);
              const toMe = relationPhase(t, type);     // 自分から見た相手
              const fromMe = relationPhase(type, t);   // 相手から見た自分
              return (
                <li key={x.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-gray-900">
                      {x.name}
                      <span className="ml-2 text-xs font-medium text-gray-500">{type.label}・{starText(type.star, type.polarity).catch}</span>
                    </p>
                    <span className="text-xs text-gray-600 whitespace-nowrap">{PHASE_TEXT[mp].emoji} {tr("今月", "This month")} {mp}</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {tr(`あなたにとって「${toMe}」＝${PHASE_TEXT[toMe].relation}。相手にとってあなたは「${fromMe}」。`,
                      `For you: "${toMe}" = ${PHASE_TEXT[toMe].relation}. For them, you are "${fromMe}".`)}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <details className="rounded-2xl border border-gray-200 bg-white p-4 mb-4">
        <summary className="cursor-pointer list-none text-xs font-bold text-gray-700">{tr("生年月日を変える", "Change date of birth")}</summary>
        <div className="mt-3"><BirthForm current={me.birthDate} compact /></div>
      </details>

      <SkepticNote tr={tr} />
      <About tr={tr} />
    </div>
  );
}

/**
 * 占いを信じない人への説明。
 * 「統計学だ」とは書かない（裏付けのデータは無いし、信じない人ほどそこを突く）。
 * 代わりに「信じなくても効く」ことが実験で分かっている、という筋で書く。
 */
function Header({ tr }: { tr: T }) {
  return (
    <PageTitle title={tr("今日の一手", "Today's move")} sub={tr("今日の運気と、今日やることを1つ。読んだら、1つだけ動く。", "Today's luck and one thing to do. Read it, then do that one thing.")} />
  );
}

function Badge({ phase }: { phase: Phase }) {
  const b = phaseBadge(phase);
  if (!b) return null;
  const kind = PHASE_KIND[phase];
  return (
    <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full",
      kind === "big" ? "bg-indigo-100 text-indigo-700" : kind === "middle" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700")}>
      {b}
    </span>
  );
}

function Chip({ label, phase, active }: { label: string; phase: Phase; active: boolean }) {
  const kind = PHASE_KIND[phase];
  return (
    <div className={cn("rounded-lg px-1 py-1.5 text-center border",
      active ? "border-gray-900 bg-gray-900 text-white" :
      kind === "big" ? "border-indigo-100 bg-indigo-50 text-indigo-800" :
      kind === "middle" ? "border-amber-100 bg-amber-50 text-amber-800" :
      kind === "small" ? "border-emerald-100 bg-emerald-50 text-emerald-800" : "border-gray-100 bg-white text-gray-700")}>
      <p className="text-[10px] leading-none opacity-80">{label}</p>
      <p className="text-[11px] font-semibold leading-tight mt-1">{PHASE_TEXT[phase].emoji}{phase}</p>
    </div>
  );
}

function PhaseCard({ title, phase, text, lines, footer }: {
  title: string; phase: Phase; text: { emoji: string; name: string }; lines: [string, string][]; footer?: string;
}) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold tracking-widest text-gray-400">{title}</p>
        <Badge phase={phase} />
      </div>
      <p className="text-lg font-bold text-gray-900 mt-1">
        <span className="mr-1.5">{text.emoji}</span>{phase}<span className="text-sm font-semibold text-gray-500 ml-2">{text.name}</span>
      </p>
      <dl className="mt-2 space-y-1">
        {lines.map(([k, v]) => (
          <div key={k} className="flex gap-2 text-xs">
            <dt className="w-12 flex-shrink-0 font-semibold text-gray-500">{k}</dt>
            <dd className="text-gray-700 leading-relaxed">{v}</dd>
          </div>
        ))}
      </dl>
      {footer && <p className="text-[11px] text-gray-500 mt-2 pt-2 border-t border-gray-100">{footer}</p>}
    </div>
  );
}

function SkepticNote({ tr }: { tr: T }) {
  return (
    <details className="rounded-2xl border border-gray-200 bg-white p-4 mb-4">
      <summary className="cursor-pointer list-none text-xs font-bold text-gray-700">{tr("占い、信じてない人へ", "Don't believe in fortunes?")} <span className="font-normal text-gray-400">{tr("（タップで開く）", "(tap to open)")}</span></summary>
      <div className="mt-3 text-xs text-gray-600 leading-relaxed space-y-3">
        <div>
          <p className="font-bold text-gray-800">{tr("これは何か", "What is this?")}</p>
          <p className="mt-0.5">{tr("暦です。生まれた日の干支（えと）で6つに分け、12年の周期で読む。四柱推命と同じ系統で、干支の暦そのものは1000年以上使われてきたものです。", "A calendar. People are split into 6 types by the zodiac sign (eto) of their birth date and read on a 12-year cycle. It belongs to the same family as Four Pillars of Destiny, and the eto calendar itself has been used for over 1,000 years.")}</p>
        </div>
        <div>
          <p className="font-bold text-gray-800">{tr("使う理由", "Why we use it")}</p>
          <p className="mt-0.5">{tr("実験で分かっていることが2つあります。", "Experiments have shown two things.")}</p>
          <ol className="list-decimal pl-5 mt-1 space-y-1.5">
            <li><span className="font-semibold text-gray-800">{tr("「幸運」を感じると、自信を通して実際の成果が上がる。", "Feeling lucky improves real results, through confidence. ")}</span>{tr("お守りを持つ、「うまくいく」と言われる、それだけでゴルフや記憶の課題の成績が上がった。理由は「自分はできる」という感覚が強まるから（Damisch ほか 2010, Psychological Science）。", "Holding a lucky charm, or being told \"you'll do well\", was enough to improve golf and memory scores, because it strengthens the feeling \"I can do this\" (Damisch et al. 2010, Psychological Science).")}</li>
            <li><span className="font-semibold text-gray-800">{tr("「今日これをやる」と具体的に決めると、実行率が大きく上がる。", "Deciding exactly \"I'll do this today\" makes you far more likely to do it. ")}</span>{tr("やる気ではなく「いつ・何を」を決めることが効く（実行意図の研究、90本以上の実験のまとめ）。", "It's deciding when and what that works, not motivation (research on implementation intentions, a review of 90+ experiments).")}</li>
          </ol>
        </div>
        <div>
          <p className="font-bold text-gray-800">{tr("だから、このページはこう作ってあります", "So this page is built like this")}</p>
          <p className="mt-0.5">{tr("大殺界は「ダメな時期」ではなく「充電期」。そして必ず「今日の一手」を出す。読んだあとに1つ動けば、それで元は取れています。", "Daisakkai is not a \"bad period\" but a \"recharge period\". And there is always a \"today's move\". If you do one thing after reading, it has paid off.")}</p>
        </div>
        <p className="text-gray-500">{tr("信じるかどうかは自由。", "Believe it or not, it's up to you.")}</p>
      </div>
    </details>
  );
}

function About({ tr }: { tr: T }) {
  return (
    <div className="rounded-2xl bg-gray-50 border border-gray-200 p-4 text-xs text-gray-500 leading-relaxed">
      <p className="flex items-center gap-1.5 font-bold text-gray-600 mb-1"><Info size={12} /> {tr("この占いについて", "About this reading")}</p>
      <p>{tr("六星占術の考え方をもとに、生まれた日の干支から6つの星（土星・金星・火星・天王星・木星・水星）と＋−を出し、12の運気を年・月・日で読んでいます。年は年の干支、月は月の干支、日は日の干支で決まるので、同じ人なら誰が計算しても同じ結果になります。", "Based on Rokusei Senjutsu (Six Star astrology): your birth date's eto gives one of 6 stars (Saturn, Venus, Mars, Uranus, Jupiter, Mercury) with + or −, and 12 phases are read by year, month and day. Each is set by that year's, month's or day's eto, so anyone calculating gets the same result for the same person.")}</p>
      <p className="mt-1">{tr("当たる・当たらないより、「今日はこれをやる」を決める道具として。充電期（大殺界）は休んで備える時期で、悪い時期ではありません。", "Use it less as a prediction and more as a tool to decide \"I'll do this today\". The recharge period (daisakkai) is a time to rest and prepare, not a bad time.")}</p>
      <p className="mt-1">{tr("迷ったら ", "If unsure, ask the ")}<Link href="/assistant" className="underline">{tr("アシスタント", "assistant")}</Link>{tr(" に「今月の自分のレッスン数は？」と聞いて、数字と合わせて見てください。", " \"How many lessons did I do this month?\" and look at it alongside the numbers.")}</p>
    </div>
  );
}

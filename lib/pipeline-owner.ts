// 応募者・新規のお客さまの「担当」を見抜く（2026-12-29 尚樹「担当誰とかってパッと見れるように。LINE とかメールを読み取って見抜いてほしい」）。
// 計算だけ（DB・ネットにつながない）。テスト tests/pipeline-owner.test.mjs。
//
// 分かること・分からないこと：
// ・メール … FIT STAGE の Gmail から送った返信の文（「FIT STAGE の野口です」・署名）に入っている名前で見分ける。
// ・WhatsApp … アプリから送った返信の文もポータルに届くので、語尾の名前で見分ける（detectOwnerFromChat）。
// ・公式LINE … こちらが送った返信は、LINE の仕組みでポータルに届かない。読めるのはお客さまの文だけなので、
//   お客さまがこちらを名前で呼んでいれば（「野口さん」）それで見分ける（detectOwnerFromInbound）。
//   → 無ければ、ポータルで「返信済み」を押した人・「顧客と体験を登録」をした人・メモを書いた人を担当にする（lib/pipeline.ts の touchPipelineOwner）。
// ・どれも無い行 … 受付の担当を「見込み」として出す（保存はしない）：英語の人＝英語のお客さまの担当、ほか＝日本語のお客さまの担当、応募者＝応募の担当。

export interface OwnerStaff {
  id: string;
  name: string;
  email?: string | null;
  /** 代表。確定メールなどの決まった署名に名前が入るので、ほかの人の名前もあるときはそちらを取る */
  isOwner?: boolean;
  /** 呼び名（「サム」「Aimi」など。lib/pipeline-access.ts の OWNER_ALIASES） */
  aliases?: readonly string[];
}

const JA = /[\u3040-\u30ff\u3400-\u9fff]/;

/**
 * その人を指す言葉：姓・名（2字以上）、つなげた名前、呼び名、メールの @ より前（英字だけ・3〜12字）。
 * 空白の無い日本語の名前（「野口愛美」）は、先頭2字を姓・残りを名として足す。
 */
export function staffTokens(s: OwnerStaff): string[] {
  const parts = s.name.split(/[\s　]+/).map((p) => p.trim()).filter((p) => p.length >= 2);
  const out = new Set<string>(parts);
  const joined = s.name.replace(/[\s　]+/g, "");
  if (joined.length >= 2) out.add(joined);
  if (parts.length === 1 && JA.test(joined) && !/[A-Za-z]/.test(joined) && joined.length >= 3 && joined.length <= 5) {
    out.add(joined.slice(0, 2));
    if (joined.length - 2 >= 2) out.add(joined.slice(2));
  }
  for (const a of s.aliases ?? []) if (a.trim().length >= 2) out.add(a.trim());
  const local = (s.email ?? "").split("@")[0] ?? "";
  if (/^[a-z]{3,12}$/i.test(local)) out.add(local);
  return [...out];
}

/** こちらが書いた所だけ残す（引用「>」と、「…wrote:」「…書きました:」「-----Original」より下を落とす） */
export function ownText(text: string): string {
  const lines = text.split(/\r?\n/);
  const cut = lines.findIndex((l) => /^\s*On .+wrote:\s*$/i.test(l) || /(書きました|のメッセージ)[:：]\s*$/.test(l) || /^-{3,}\s*Original/i.test(l) || /^\d{4}年\d{1,2}月\d{1,2}日.*<[^>]+@[^>]+>/.test(l));
  return (cut >= 0 ? lines.slice(0, cut) : lines).filter((l) => !/^\s*>/.test(l)).join("\n");
}

function countToken(text: string, token: string): number {
  const esc = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // 「野口様」「野口さん」は相手やほかの人を呼んでいるので数えない。英字は単語として合うものだけ
  const re = JA.test(token) ? new RegExp(`${esc}(?!\\s*(様|さま|さん|氏))`, "g") : new RegExp(`(?<![A-Za-z])${esc}(?![A-Za-z])`, "gi");
  return (text.match(re) ?? []).length;
}

/** こちらから送ったメールの文から、書いた人を見抜く。決められないときは undefined */
export function detectOwnerFromMail(text: string, staff: OwnerStaff[]): string | undefined {
  // 「坂根 尚樹」と「坂根尚樹」を同じに見るため、日本語の字の間の空白は詰める
  const body = ownText(text).replace(/(?<=[\u3040-\u30ff\u3400-\u9fff])[ 　]+(?=[\u3040-\u30ff\u3400-\u9fff])/g, "");
  if (!body.trim()) return undefined;
  const hits = staff
    .map((s) => ({ s, n: Math.max(0, ...staffTokens(s).map((t) => countToken(body, t))) }))
    .filter((h) => h.n > 0);
  if (hits.length === 0) return undefined;
  const others = hits.filter((h) => !h.s.isOwner);
  if (others.length === 1) return others[0].s.id;
  if (others.length > 1) {
    const top = [...others].sort((a, b) => b.n - a.n);
    return top[0].n > top[1].n ? top[0].s.id : undefined; // 2人が同じ数なら決めない
  }
  return hits[0].s.id; // 代表だけ
}

/**
 * WhatsApp など、こちらが送った文が読めるやりとりから担当を見抜く（2026-12-29 尚樹「返信は語尾にこっちの名前入れてるから、やり取りから見抜けない？」）。
 * 新しい返信から順に見て、名前が入っている最初の1通の人。
 */
export function detectOwnerFromChat(outTexts: string[], staff: OwnerStaff[]): string | undefined {
  for (let i = outTexts.length - 1; i >= 0; i--) {
    const who = detectOwnerFromMail(outTexts[i], staff);
    if (who) return who;
  }
  return undefined;
}

/**
 * お客さまが書いた文から担当を見抜く：「野口さん」「サム様」「Hi Sam」のように、こちらの人を名前で呼んでいる。
 * 公式LINE はこちらの返信がポータルに届かないので、読めるのはこれだけ。いちばん多く呼ばれた人（同じ数なら決めない）。
 */
export function detectOwnerFromInbound(texts: string[], staff: OwnerStaff[]): string | undefined {
  const body = texts.join("\n");
  if (!body.trim()) return undefined;
  const count = (token: string): number => {
    const esc = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = JA.test(token) ? new RegExp(`${esc}\\s*(さん|様|さま)`, "g") : new RegExp(`(?<![A-Za-z])${esc}(?![A-Za-z])`, "gi");
    return (body.match(re) ?? []).length;
  };
  const hits = staff.map((s) => ({ id: s.id, n: Math.max(0, ...staffTokens(s).map(count)) })).filter((h) => h.n > 0).sort((a, b) => b.n - a.n);
  if (hits.length === 0) return undefined;
  return hits.length === 1 || hits[0].n > hits[1].n ? hits[0].id : undefined;
}

/** 英語の人か（WhatsApp から来た、または名前・最初の文に日本語の字が無い） */
export function looksEnglish(e: { source: string; name?: string; detail?: string }): boolean {
  if (e.source === "whatsapp") return true;
  const text = `${e.name ?? ""}${e.detail ?? ""}`;
  return /[A-Za-z]{3}/.test(text) && !JA.test(text);
}

/** 担当がまだ分からない行の「見込み」（保存しない）。受付の担当の中から選ぶ */
export function guessOwner(
  e: { kind: "applicant" | "lead"; source: string; name?: string; detail?: string },
  desk: { id: string; notifyRecruit?: boolean; notifyCustomer?: boolean; notifyCustomerEn?: boolean }[],
): string | undefined {
  if (e.kind === "applicant") return desk.find((m) => m.notifyRecruit)?.id;
  const en = looksEnglish(e);
  return (en ? desk.find((m) => m.notifyCustomerEn) : desk.find((m) => m.notifyCustomer))?.id
    ?? desk.find((m) => m.notifyCustomer)?.id;
}

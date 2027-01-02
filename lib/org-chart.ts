// 組織図（/org。2027-01-02 尚樹「坂根 → グローバル → サム → エリア別／愛美 → トレーナー → エリア別」）。
// 計算と、人ごとの写真・英語の名前・エリアの初めの値だけ。DB は読まない（読むのは app/(dashboard)/org/page.tsx）。
//
// - どちらのチームか：担当者マスタの「グローバルチーム」（members.team = 'english'）。新しく足した人は自動で入る。
// - エリア：担当者マスタの「エリア・時間帯」に入っていればそこから都道府県を拾う。無ければ、下の PROFILES の areas。
// - 住所・在留資格・契約の状態は、この画面に出さない（全員が見る画面のため）。

export interface OrgArea { key: string; ja: string; en: string; words: RegExp; stores?: string; storesEn?: string }

/** 並びは東から。words は「エリア・時間帯」に書かれた文から拾う言葉 */
export const ORG_AREAS: readonly OrgArea[] = [
  { key: "hokkaido", ja: "北海道", en: "Hokkaido", words: /北海道|札幌|hokkaido|sapporo/i },
  { key: "ibaraki", ja: "茨城", en: "Ibaraki", words: /茨城|古河|ibaraki/i },
  { key: "gunma", ja: "群馬", en: "Gunma", words: /群馬|太田市|高崎|前橋|gunma/i, stores: "群馬太田店", storesEn: "Gunma Ota" },
  { key: "saitama", ja: "埼玉", en: "Saitama", words: /埼玉|さいたま|saitama/i },
  { key: "chiba", ja: "千葉", en: "Chiba", words: /千葉|柏|chiba/i },
  { key: "tokyo", ja: "東京", en: "Tokyo", words: /東京|23区|２３区|tokyo/i, stores: "西日暮里店", storesEn: "Nishi-Nippori" },
  { key: "kanagawa", ja: "神奈川", en: "Kanagawa", words: /神奈川|横浜|川崎|湘南|kanagawa|yokohama/i, stores: "横浜関内店", storesEn: "Yokohama Kannai" },
  { key: "aichi", ja: "愛知", en: "Aichi", words: /愛知|名古屋|aichi|nagoya/i },
  { key: "shiga", ja: "滋賀", en: "Shiga", words: /滋賀|大津|shiga/i },
  { key: "kyoto", ja: "京都", en: "Kyoto", words: /京都|kyoto/i },
  { key: "osaka", ja: "大阪", en: "Osaka", words: /大阪|北摂|吹田|豊中|高槻|江坂|庄内|曽根|梅田|osaka/i, stores: "江坂店・庄内店・曽根城山店", storesEn: "Esaka, Shonai, Sone-Shiroyama" },
  { key: "hyogo", ja: "兵庫", en: "Hyogo", words: /兵庫|神戸|西宮|芦屋|尼崎|hyogo|kobe/i, stores: "神戸・元町の提携ジム", storesEn: "Partner gym in Motomachi, Kobe" },
  { key: "nara", ja: "奈良", en: "Nara", words: /奈良|nara/i },
  { key: "fukuoka", ja: "福岡", en: "Fukuoka", words: /福岡|博多|fukuoka/i },
  { key: "okinawa", ja: "沖縄", en: "Okinawa", words: /沖縄|那覇|宜野湾|okinawa|naha/i, stores: "宜野湾店", storesEn: "Ginowan" },
];

/** 「大阪市・北摂・神戸」→ ["osaka","hyogo"]。「東京都」の中の「京都」は拾わない */
export function areasFromText(text?: string | null): string[] {
  const s = (text ?? "").replace(/東京都/g, "東京");
  return s.trim() ? ORG_AREAS.filter((a) => a.words.test(s)).map((a) => a.key) : [];
}

interface Profile {
  /** 画面に出す名前（無ければ担当者マスタの名前） */
  ja?: string;
  en: string;
  /** public/org/ の写真（HP のトレーナー紹介と同じ写真を小さくしたもの） */
  photo?: string;
  areas?: string[];
  note?: string;
  noteEn?: string;
  /** もう一方のチームも兼ねる（藤島さん：英語も日本語も） */
  both?: boolean;
}

export const ORG_OWNER_ID = "add79d96-7981-4860-a65a-1b5f269123da";
export const ORG_GLOBAL_LEAD_ID = "cf37ac25-d239-4173-9a99-d9b4791dd483"; // サム
export const ORG_JAPAN_LEAD_ID = "f8f24131-e149-47bb-99d1-cff42d8f9640"; // 野口愛美
/** 本部（トレーナーではない人） */
const HQ_IDS: readonly string[] = ["ca4dcf32-433d-4df4-9c91-55b38c747c32"]; // 中西
/** もう動いていない人（担当者マスタには残っている。2027-01-01 にログインを止めた人） */
const HIDDEN_IDS: readonly string[] = [
  "1766f0e9-3486-4904-a5bd-af19708b52f4", // 中村
  "0a3cb542-75bd-4815-8272-7b9c1fa2a265", // 植田
];

/** 人ごとの写真・英語の名前・エリアの初めの値。担当者マスタに「エリア」を入れると、そちらが先 */
const PROFILES: Readonly<Record<string, Profile>> = {
  [ORG_OWNER_ID]: { ja: "坂根 尚樹", en: "Naoki Sakane", photo: "sakane" },
  [ORG_GLOBAL_LEAD_ID]: { ja: "サム", en: "Sam Ancora", photo: "sam" },
  [ORG_JAPAN_LEAD_ID]: { ja: "野口 愛美", en: "Aimi Noguchi", photo: "noguchi" },
  "ca4dcf32-433d-4df4-9c91-55b38c747c32": { en: "Yasunori Nakanishi" },
  // グローバルチーム
  "14b4e105-7051-4efb-bcb4-d092b7a933b3": { ja: "ルーク", en: "Luke Cooper", photo: "luke", areas: ["hyogo"] },
  "2fbab5ad-8c56-4ea2-ac77-dba512aa7ed3": { ja: "カラム", en: "Karam Alomari", photo: "karam", areas: ["kyoto"] },
  "4b4971b5-34b6-4e87-9691-d2e55f966400": { ja: "カール", en: "Carl Pontin", photo: "carl", areas: ["osaka"] },
  "71dcef8e-ba98-4243-a7c7-9da67a1c2fdb": { ja: "トーマス", en: "Thomas Woznow", areas: ["aichi"] },
  "92d331a9-857b-4a65-bb8f-93462a5bd494": { ja: "アンディ", en: "Andy Duncan", photo: "andy", areas: ["tokyo"] },
  "6105ffd4-7246-43de-904f-8cb4287cd5cb": { ja: "ダニエル", en: "Daniel Frith", areas: ["tokyo"] },
  "14c33136-28f8-4b2e-981f-b17084e5c692": { ja: "シヤ", en: "Siya Zulu", areas: ["osaka"] },
  "68142523-26d7-474d-a0f0-7159a5040c04": { ja: "アクセル", en: "Axel Gimenez", areas: ["kyoto"] },
  "4ce08ab6-0ad2-4841-a85d-cad58d4363a4": { en: "Shugo Fujishima", areas: ["tokyo"], both: true },
  // 日本語チーム
  "df9806d9-3ce4-4d40-94a9-31bb82f2b8d2": { en: "Kentaro Nawa", photo: "nawa", areas: ["gunma"] },
  "6665f48d-6bd0-4d1a-a46c-fe6341f914e0": { en: "Nanae Takahashi", photo: "takahashi", areas: ["tokyo"] },
  "7ba4e246-fb77-4e33-b79c-10bef015c3af": { en: "Kenji Nishizuka", photo: "nishizuka", areas: ["kanagawa"] },
  "6764cee5-f7a1-4d11-9d30-7d374ef8f744": { ja: "杉元 祐也", en: "Yuya Sugimoto", areas: ["osaka"] },
  "d56e26f2-91af-4e4d-8f68-ed7e039cc771": { ja: "渡辺 英邦", en: "Hidekuni Watanabe", areas: ["osaka"] },
  "4c283914-6008-4f2e-82ec-82b66b204921": { en: "Momoka Iwasa", photo: "iwasa", areas: ["osaka"] },
  "6a89be36-5eb7-4eac-94c7-4f52544c15c1": { en: "Tsubasa Morii", photo: "morii", areas: ["osaka"] },
  "246c6667-36af-4d1f-b59c-a422382842ab": { en: "Takaaki Hirata", photo: "hirata", areas: ["osaka"], note: "ストレッチ", noteEn: "Stretching" },
  "076d328a-73c6-458e-823d-3b8f93d28326": { en: "Naomi Igaku", photo: "igaku", areas: ["osaka"] },
  "070bb043-48a2-4807-a95c-caf2c2001656": { en: "Yuma Sunda" },
  "717b0646-05c1-43e4-90f7-5f4e05ba4937": { en: "Tomoya Tanaka", photo: "tanaka", areas: ["okinawa"] },
};

/** 担当者マスタにまだ登録していない人（HP には載っている）。あとで同じ名前で登録されたら、写真などを引き継いで1人だけ出る */
const UNREGISTERED: readonly (Profile & { id: string; ja: string; group: "japan" | "hq"; role?: string; roleEn?: string })[] = [
  { id: "x-yamane", group: "japan", ja: "山根 詩乃", en: "Shino Yamane", photo: "yamane", areas: ["osaka"] },
  { id: "x-sumida", group: "japan", ja: "住田 健", en: "Ken Sumida", photo: "sumida", areas: ["osaka"] },
  { id: "x-ishikawa", group: "japan", ja: "石川 ジョン", en: "John Ishikawa", photo: "ishikawa", areas: ["osaka"] },
  { id: "x-mukuno", group: "hq", ja: "椋野 雄司", en: "Yuji Mukuno", photo: "mukuno", role: "システム・Web・SNS", roleEn: "Systems, web & social" },
];

export interface OrgPerson { id: string; ja: string; en: string; photo?: string; note?: string; noteEn?: string; /** 兼任で出している（もう一方のチームが本来の所属） */ extra?: boolean }
export interface OrgTeam { lead?: OrgPerson; count: number; areas: { key: string; people: OrgPerson[] }[]; /** エリアが分からない人 */ noArea: OrgPerson[] }
export interface OrgChart { owner?: OrgPerson; hq: OrgPerson[]; global: OrgTeam; japan: OrgTeam; /** 人がいるエリア（東から） */ areaKeys: string[] }

export interface OrgMemberInput { id: string; name: string; role?: string; team?: string; languages?: string; avatarUrl?: string; isOwner?: boolean; areas?: string }

const EN_LANG: Readonly<Record<string, string>> = { 日本語: "Japanese", イタリア語: "Italian", アラビア語: "Arabic" };
/** 「English・日本語（N4）」→ 日本語「英語・日本語」／英語 "English, Japanese" */
function langNote(s: string | undefined): { note?: string; noteEn?: string } {
  const list = (s ?? "").split("・").map((x) => x.replace(/[（(].*$/, "").trim()).filter(Boolean);
  if (list.length === 0) return {};
  return { note: list.map((x) => (x === "English" ? "英語" : x)).join("・"), noteEn: list.map((x) => EN_LANG[x] ?? x).join(", ") };
}

const bare = (s: string) => s.replace(/\s+/g, "");
/** 人ごとの決まり。id に無ければ、HP にだけ載っていた人の名前で探す（登録したあとも写真・エリアを引き継ぐ） */
function profileOf(m: { id: string; name: string }): Profile | undefined {
  return PROFILES[m.id] ?? UNREGISTERED.find((u) => bare(u.ja) === bare(m.name));
}

export function buildOrgChart(members: readonly OrgMemberInput[]): OrgChart {
  const person = (m: OrgMemberInput, withLang: boolean): OrgPerson => {
    const p = profileOf(m);
    const name = m.name.replace(/\s+/g, " ").trim();
    return {
      id: m.id, ja: p?.ja ?? name, en: p?.en ?? name,
      photo: p?.photo ? `/org/${p.photo}.webp` : m.avatarUrl,
      ...(p?.note ? { note: p.note, noteEn: p.noteEn } : withLang ? langNote(m.languages) : {}),
    };
  };
  const byId = new Map(members.map((m) => [m.id, m]));
  const lead = (id: string) => { const m = byId.get(id); return m ? person(m, false) : undefined; };
  const ownerRow = members.find((m) => m.isOwner);

  type Entry = { person: OrgPerson; areas: string[] };
  const globalList: Entry[] = [], japanList: Entry[] = [], hq: OrgPerson[] = [];
  for (const m of members) {
    if (m.isOwner || m.id === ORG_GLOBAL_LEAD_ID || m.id === ORG_JAPAN_LEAD_ID || HIDDEN_IDS.includes(m.id)) continue;
    if (HQ_IDS.includes(m.id)) { hq.push({ ...person(m, false), note: m.role, noteEn: "Support" }); continue; }
    const typed = areasFromText(m.areas);
    const areas = typed.length ? typed : profileOf(m)?.areas ?? [];
    const isGlobal = m.team === "english";
    (isGlobal ? globalList : japanList).push({ person: person(m, isGlobal), areas });
    if (isGlobal && profileOf(m)?.both) japanList.push({ person: { ...person(m, true), extra: true }, areas });
  }
  for (const u of UNREGISTERED) {
    // あとで担当者マスタに同じ名前で登録されたら、二重に出さない
    if (members.some((m) => bare(m.name) === bare(u.ja))) continue;
    const p: OrgPerson = { id: u.id, ja: u.ja, en: u.en, photo: u.photo ? `/org/${u.photo}.webp` : undefined, note: u.role, noteEn: u.roleEn };
    if (u.group === "hq") hq.push(p); else japanList.push({ person: p, areas: u.areas ?? [] });
  }

  const team = (leadId: string, list: Entry[]): OrgTeam => ({
    lead: lead(leadId),
    count: list.length,
    areas: ORG_AREAS.map((a) => ({ key: a.key, people: list.filter((e) => e.areas.includes(a.key)).map((e) => e.person) })).filter((a) => a.people.length > 0),
    noArea: list.filter((e) => e.areas.length === 0).map((e) => e.person),
  });
  const g = team(ORG_GLOBAL_LEAD_ID, globalList), j = team(ORG_JAPAN_LEAD_ID, japanList);
  return {
    owner: ownerRow ? person(ownerRow, false) : undefined, hq, global: g, japan: j,
    areaKeys: ORG_AREAS.filter((a) => [...g.areas, ...j.areas].some((x) => x.key === a.key)).map((a) => a.key),
  };
}

/**
 * 日本の祝日（2026-12-07 尚樹「カレンダーに祝日も。色も変えて」）。
 *
 * 外のサービスやライブラリは使わず、祝日法の決まりから計算する（読み込みが増えない・止まらない）。
 * - 決まった日（元日・建国記念の日・天皇誕生日 2/23・昭和の日・憲法記念日・みどりの日・こどもの日・山の日・文化の日・勤労感謝の日）
 * - 第◯月曜（成人の日・海の日・敬老の日・スポーツの日）
 * - 春分の日・秋分の日（1980〜2099年の近似式。国立天文台の発表と同じ日になる）
 * - 振替休日（祝日が日曜なら、その後のいちばん近い祝日でない日）
 * - 国民の休日（祝日と祝日にはさまれた平日）
 * 2022年以降を正しく出す（2020・2021年の五輪の移動は入れていない）。
 * 法律が変わって祝日が増えたり動いたりしたら、ここを直す。
 */

const cache = new Map<number, Map<string, string>>();

const key = (m: number, d: number) => `${m}-${d}`;

/** その月の第n月曜日（1始まり）の日 */
function nthMonday(y: number, m: number, n: number): number {
  const first = new Date(y, m - 1, 1).getDay(); // 0=日
  const firstMonday = 1 + ((8 - first) % 7);
  return firstMonday + (n - 1) * 7;
}

function equinox(y: number, base: number): number {
  return Math.floor(base + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
}

function build(y: number): Map<string, string> {
  const h = new Map<string, string>();
  h.set(key(1, 1), "元日");
  h.set(key(1, nthMonday(y, 1, 2)), "成人の日");
  h.set(key(2, 11), "建国記念の日");
  h.set(key(2, 23), "天皇誕生日");
  h.set(key(3, equinox(y, 20.8431)), "春分の日");
  h.set(key(4, 29), "昭和の日");
  h.set(key(5, 3), "憲法記念日");
  h.set(key(5, 4), "みどりの日");
  h.set(key(5, 5), "こどもの日");
  h.set(key(7, nthMonday(y, 7, 3)), "海の日");
  h.set(key(8, 11), "山の日");
  h.set(key(9, nthMonday(y, 9, 3)), "敬老の日");
  h.set(key(9, equinox(y, 23.2488)), "秋分の日");
  h.set(key(10, nthMonday(y, 10, 2)), "スポーツの日");
  h.set(key(11, 3), "文化の日");
  h.set(key(11, 23), "勤労感謝の日");

  const isHoliday = (d: Date) => d.getFullYear() === y && h.has(key(d.getMonth() + 1, d.getDate()));

  // 国民の休日：前の日と次の日が祝日の平日（日曜は除く）
  for (let t = new Date(y, 0, 2); t.getFullYear() === y; t.setDate(t.getDate() + 1)) {
    if (isHoliday(t) || t.getDay() === 0) continue;
    const prev = new Date(t); prev.setDate(t.getDate() - 1);
    const next = new Date(t); next.setDate(t.getDate() + 1);
    if (isHoliday(prev) && isHoliday(next)) h.set(key(t.getMonth() + 1, t.getDate()), "国民の休日");
  }

  // 振替休日：日曜の祝日のあと、いちばん近い祝日でない日
  const sundays = [...h.keys()]
    .map((k) => { const [m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); })
    .filter((d) => d.getDay() === 0);
  for (const sun of sundays) {
    const t = new Date(sun);
    do { t.setDate(t.getDate() + 1); } while (isHoliday(t));
    if (t.getFullYear() === y) h.set(key(t.getMonth() + 1, t.getDate()), "振替休日");
  }
  return h;
}

/** 祝日ならその名前、そうでなければ null。月は1〜12 */
export function holidayName(y: number, m: number, d: number): string | null {
  let h = cache.get(y);
  if (!h) { h = build(y); cache.set(y, h); }
  return h.get(key(m, d)) ?? null;
}

/** 祝日の英語名（ポータルを英語にしたとき用） */
export const HOLIDAY_EN: Record<string, string> = {
  元日: "New Year's Day",
  成人の日: "Coming of Age Day",
  建国記念の日: "National Foundation Day",
  天皇誕生日: "Emperor's Birthday",
  春分の日: "Vernal Equinox Day",
  昭和の日: "Showa Day",
  憲法記念日: "Constitution Day",
  みどりの日: "Greenery Day",
  こどもの日: "Children's Day",
  海の日: "Marine Day",
  山の日: "Mountain Day",
  敬老の日: "Respect for the Aged Day",
  秋分の日: "Autumnal Equinox Day",
  スポーツの日: "Sports Day",
  文化の日: "Culture Day",
  勤労感謝の日: "Labor Thanksgiving Day",
  振替休日: "Substitute Holiday",
  国民の休日: "Citizens' Holiday",
};

// トレーナーごとの 対応エリア・行ける時間帯（2026-12-25）。画面（ブラウザ）からも読む型と計算だけ。
// DB を読むのは member-work-info.ts（サーバーだけ）。

export interface MemberWorkInfo {
  /** 対応エリア（例：大阪市・北摂・神戸） */
  areas?: string;
  /** 行ける時間帯（例：平日 18時以降／土日 終日） */
  hours?: string;
  /** メモ（移動手段・得意なことなど） */
  note?: string;
}

/** 一覧のカードに出す分（サーバーで作って渡す。住所そのものは入れない） */
export interface MemberQuickInfo extends MemberWorkInfo {
  /** 住まい（市区町村まで。番地・建物は入れない） */
  livesIn?: string;
  /** 在留資格と期限（代表にだけ渡す） */
  visa?: string;
}

export const WORK_INFO_MAX = { areas: 200, hours: 200, note: 300 } as const;

// 区まで出す市（政令指定都市）
const WARD_CITIES = "札幌|仙台|さいたま|千葉|横浜|川崎|相模原|新潟|静岡|浜松|名古屋|京都|大阪|堺|神戸|岡山|広島|北九州|福岡|熊本";
const PREF = "(北海道|東京都|(?:京都|大阪)府|[^\\s\\d]{2,3}県)";

/**
 * 住所から「市区町村まで」を取り出す（兵庫県神戸市東灘区… → 兵庫県神戸市東灘区）。
 * 都道府県から始まっていない住所（ローマ字など）は、何も返さない（番地まで出してしまわないため）。
 */
export function cityOf(address?: string | null): string | undefined {
  const s = (address ?? "").replace(/^[〒\s\d０-９\-－ー‐]+/, "").replace(/\s+/g, "");
  if (!s) return undefined;
  const pref = s.match(new RegExp(`^${PREF}`));
  if (!pref) return undefined;
  const rest = s.slice(pref[0].length);
  const ward = rest.match(new RegExp(`^(?:${WARD_CITIES})市[^\\d０-９]{1,4}?区`));
  if (ward) return pref[0] + ward[0];
  const m = rest.match(/^[^\d０-９]+?[市区町村]/);
  if (!m) return undefined;
  let city = m[0];
  // 四日市市・大町市・十日町市のように、途中の「市・町」で切れたときは次の「市」まで
  if (rest[city.length] === "市") city += "市";
  return pref[0] + city;
}

export function hasWorkInfo(w?: MemberWorkInfo): boolean {
  return !!(w && (w.areas || w.hours || w.note));
}

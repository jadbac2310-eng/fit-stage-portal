// 1レッスンあたりの単価
export const LESSON_PRICE: Record<string, number> = {
  "月2回":     9350,   // 18,700 / 2
  "月4回":     9100,   // 36,400 / 4
  "月8回":     9350,   // 74,800 / 8
  "回数券":    9300,   // 回数券レッスン1回あたり（必要に応じて調整）
  "都度":       9900,
  // 旧コース名（既存レッスンの互換用）
  "回数券8回":  9600,
  "回数券16回": 9300,
  "回数券32回": 9000,
  "体験レッスン": 6600,
  "体験レッスン2名": 9900,     // 店舗の体験・ペア（2名合計。HPの料金・確定メールと同じ額）
  "出張体験レッスン": 9900,   // 出張の体験（2026-11-18〜。通常の出張1名60分と同じ額）
  "出張体験レッスン2名": 13500, // 出張の体験・2名（通常の出張2名60分と同じ額。2名合計）
};

/**
 * 英語で受ける出張の料金（2026-12-18 尚樹「英語パーソナル値上げ 11,000円」）。
 * HP の英語ページと同じ：1名60分 11,000円・体験も同じ（1名 11,000円／2名 15,000円）。
 * 顧客の「英語の料金を使い始める日」（customers.english_price_from）以降の回だけに使う。
 * 新しい英語のお客様は登録した日、今いる英語のお客様は 2027-03-01 から。
 */
export const ENGLISH_ONSITE_SINGLE_PRICE = 11000;
export const ENGLISH_ONSITE_TRIAL_PRICE = 11000;
export const ENGLISH_ONSITE_TRIAL_PAIR_PRICE = 15000;

/** 日本時間の日付（YYYY-MM-DD） */
function jstDate(iso: string): string | null {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return new Date(t + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

/** その回（scheduledAt）に、このお客さまの英語の料金が効いているか */
export function isEnglishPriceOn(
  cust: { englishPriceFrom?: string | null } | null | undefined,
  scheduledAt: string | null | undefined,
): boolean {
  const from = cust?.englishPriceFrom;
  if (!from || !scheduledAt) return false;
  const d = jstDate(scheduledAt);
  return d != null && d >= from.slice(0, 10);
}

/**
 * 単発の回の、英語の出張の料金。英語の料金が効いている出張の回なら 11,000円、ほかは null。
 * この回だけの金額・段階単価・顧客の都度単価が入っていれば、そちらが先（呼び出し側で先に見る）。
 */
export function englishOnsiteSinglePrice(
  cust: { englishPriceFrom?: string | null } | null | undefined,
  lesson: { deliveryMode?: string | null; scheduledAt?: string | null },
): number | null {
  return lesson.deliveryMode === "onsite" && isEnglishPriceOn(cust, lesson.scheduledAt)
    ? ENGLISH_ONSITE_SINGLE_PRICE : null;
}

/**
 * オンラインの料金（2026-12-15 尚樹「外国語は6600円、日本語は5500にしよか」。HP の /service/online/・/en/online/ と同じ）。
 * 金額を入れていないオンラインの回は、日本語 5,500円、英語のお客さま（「英語の料金を使い始める日」が入っている人）は 6,600円で計算する。
 * それまでは出張の単発（9,900円）で計算されていた（2026-12-18 に直した。オンラインの回はそれまで0件）。
 */
export const ONLINE_JA_PRICE = 5500;
export const ONLINE_EN_PRICE = 6600;

/** 単発の回の、オンラインの料金。オンラインの回なら日本語 5,500円／英語 6,600円、ほかは null */
export function onlineSinglePrice(
  cust: { englishPriceFrom?: string | null } | null | undefined,
  lesson: { deliveryMode?: string | null; course?: string | null },
): number | null {
  if (lesson.deliveryMode !== "online" && lesson.course !== "オンラインパーソナル") return null;
  return cust?.englishPriceFrom ? ONLINE_EN_PRICE : ONLINE_JA_PRICE;
}

// 体験レッスンのコース名（歩合計算・プランマスタでの単価キーとして使用）
export const TRIAL_LESSON_COURSE_NAME = "体験レッスン";

/**
 * 出張の体験は 9,900円（2026-11-18 尚樹「出張の場合は体験も全部とりあえず9,900円」）。
 * 店舗の体験は 6,600円のまま。HPの料金（/price/・/service/personal/ ほか）と同じにする。
 * プランマスタに「出張体験レッスン」という単発の行を足せば、そちらの金額が優先される。
 */
export const ONSITE_TRIAL_COURSE_NAME = "出張体験レッスン";
/**
 * 出張の体験・2名は 13,500円（2名合計。2026-11-18 尚樹「通常の13,500に」）。
 * 2名かどうかは、備考の「利用人数: 2名」で見分ける（lib/trial-note.ts の isPairTrialNote）。
 */
export const ONSITE_TRIAL_PAIR_COURSE_NAME = "出張体験レッスン2名";

/**
 * この日時より後に「登録した」出張の体験から 9,900円にする（日本時間 2026-11-18 0:00）。
 * それより前に登録した体験は 6,600円でご案内済みなので、過去の売上・歩合・請求は変えない。
 */
export const ONSITE_TRIAL_FROM = "2026-11-17T15:00:00.000Z";

/** 出張の体験料金（9,900円）で扱う体験かどうか。実施形態が「出張」で、切り替え日以降に登録したもの */
export function isOnsiteTrialPrice(trial: { deliveryMode?: string | null; createdAt?: string | null }): boolean {
  if (trial.deliveryMode !== "onsite" || !trial.createdAt) return false;
  const t = new Date(trial.createdAt).getTime();
  return Number.isFinite(t) && t >= new Date(ONSITE_TRIAL_FROM).getTime();
}

/**
 * 店舗の体験・2名（ペア）は 9,900円（2名合計。2026-11-18 尚樹「なおす」）。
 * 確定メールとHPは前から 9,900円なのに、売上・歩合・請求だけ 1名と同じ 6,600円で計上していたのを直した。
 * 2名かどうかは、備考の「利用人数: 2名」で見分ける（lib/trial-note.ts の isPairTrialNote）。
 * プランマスタに「体験レッスン2名」という単発の行を足せば、そちらの金額が優先される。
 */
export const STORE_PAIR_TRIAL_COURSE_NAME = "体験レッスン2名";

/**
 * 実施日がこの日時以降の体験から、店舗のペアを 9,900円で計上する（日本時間 2026-11-01 0:00）。
 * 10月までの月は 6,600円で締めて支払い済みなので、過去の売上・歩合・請求は変えない。
 */
export const STORE_PAIR_TRIAL_FROM = "2026-10-31T15:00:00.000Z";

/** 店舗のペア料金（9,900円）で扱う体験かどうか。実施形態が「店舗」で、実施日が切り替え日以降のもの（2名かどうかは別に見る） */
export function isStorePairTrialPeriod(trial: { deliveryMode?: string | null; scheduledAt?: string | null }): boolean {
  if ((trial.deliveryMode ?? "store") !== "store" || !trial.scheduledAt) return false;
  const t = new Date(trial.scheduledAt).getTime();
  return Number.isFinite(t) && t >= new Date(STORE_PAIR_TRIAL_FROM).getTime();
}

// トレーナー歩合率 (50%)
export const TRAINER_RATE = 0.50;

/**
 * オンラインのレッスンのトレーナー歩合率（80%）。2026-12-09 尚樹「オンラインフィーに限り80%」。
 * 実施形態が「オンライン」か、コースが「オンラインパーソナル」のレッスンで、
 * 日本時間 2026-12-09 0:00 以降のものだけ。それより前の回は締めた額を変えないよう 50% のまま。
 * 研修中の額・「1レッスンにつき○円」の固定額が決まっていれば、そちらが先。
 */
export const ONLINE_TRAINER_RATE = 0.80;
export const ONLINE_TRAINER_RATE_FROM = "2026-12-08T15:00:00.000Z";

/**
 * 研修中のトレーナーがオンライン（40分）を担当したときの支払額（2,000円）。2026-12-17 尚樹「2,000円」。
 * 対面の研修の額（既定 1回3,000円・60分）を40分に時間で割った額。延長があっても 2,000円のまま。
 * 日本時間 2026-12-17 0:00 以降のオンラインの回から。それより前の回は担当者マスタの研修の額のまま（締めた額を変えないため）。
 */
export const ONLINE_TRAINING_PAY = 2000;

/**
 * 新しい条件のトレーナーのオンラインの歩合率（70%）。2026-12-17 尚樹「研修は3000円から、オンラインは70%、出張は45%から」。
 * 「これから入る人だけ」。担当者マスタで「新しい条件（対面の歩合率）」を入れた人だけに使う（入れた人＝新しい条件の人）。
 * 今いるトレーナーは今までどおり（対面50%・オンライン80%）。今いる人を変えるかは 12月末に尚樹が決める。
 */
export const NEW_ONLINE_TRAINER_RATE = 0.70;
export const ONLINE_TRAINING_PAY_FROM = "2026-12-16T15:00:00.000Z";

/**
 * 新しいお客さまの歩合率（2026-12-19 尚樹「これから入会するお客さんのコミッションは全部45%。今日以降登録のお客さん全員に統一」）。
 * 日本時間 2026-12-19 0:00 以降にポータルに登録したお客さまのレッスン・体験は、だれが担当しても
 * 対面（店舗・出張・体験）45%・オンライン 70%。それより前に登録したお客さまは今までどおり（50%・80%）。
 * 先に決まる順：研修中の額 → お客さまごとの決まり（担当者×顧客の率・固定額）→ 担当者マスタの新しい条件の率 → これ → 既定。
 */
export const NEW_CUSTOMER_RATE_FROM = "2026-12-18T15:00:00.000Z";
export const NEW_CUSTOMER_TRAINER_RATE = 0.45;
export const NEW_CUSTOMER_ONLINE_RATE = 0.70;
/**
 * 2027-01-01（日本時間）以降のレッスン・体験は、お客さまの登録日に関係なく、だれが担当しても
 * 対面 45%・オンライン 70%（2026-12-19 尚樹「今いるトレーナーも、別で設定している分以外は新しい設定を反映」→「1月1日のレッスンから」）。
 * 組み合わせの率・固定額・その人の率（new_terms_rate）・研修中の額は、これより先に効く。
 */
export const ALL_NEW_RATE_FROM = "2026-12-31T15:00:00.000Z";
export function isAllNewRateDate(at?: string | null): boolean {
  if (!at) return false;
  const t = new Date(at).getTime();
  return Number.isFinite(t) && t >= new Date(ALL_NEW_RATE_FROM).getTime();
}

export function isNewTermsCustomer(c: { createdAt?: string | null } | null | undefined): boolean {
  if (!c?.createdAt) return false;
  const t = new Date(c.createdAt).getTime();
  return Number.isFinite(t) && t >= new Date(NEW_CUSTOMER_RATE_FROM).getTime();
}

export function isOnlineTrainerRateLesson(l: { deliveryMode?: string | null; course?: string | null; scheduledAt?: string | null }): boolean {
  if (l.deliveryMode !== "online" && l.course !== "オンラインパーソナル") return false;
  if (!l.scheduledAt) return false;
  const t = new Date(l.scheduledAt).getTime();
  return Number.isFinite(t) && t >= new Date(ONLINE_TRAINER_RATE_FROM).getTime();
}

/**
 * グローバルチーム統括（サム）の手当：英語のお客さま（顧客の「英語の料金を使い始める日」が入っている人。日付は見ない）の
 * 通常レッスン料の 5%。だれが教えても付く（サム本人が教えれば 45%＋5%＝50%）。2027-01-01 のレッスンから。
 * 2026-12-20 尚樹「ダキンを他のトレーナーがしたらサムに5%、他のトレーナーは45%、英語のトレーナーがしたらサムに5%」。1月からの全員45%・オンライン70%は ALL_NEW_RATE_FROM。
 * 営業の10%とは別（同じお客さまの担当営業がサムなら両方付く）。体験・FCT経由のお客さまには付かない。
 */
export const GLOBAL_LEAD_RATE = 0.05;
/** 統括の担当者（Ancora Samuel）。人が替わったらここを直す */
export const GLOBAL_LEAD_MEMBER_ID = "cf37ac25-d239-4173-9a99-d9b4791dd483";

/**
 * グローバルチーム統括（サム）の2027年1月からの条件（2026-12-23 尚樹「65%＋手当1万円でいこう」）。
 * - 本人が担当した、場所代のかからない回（ご自宅・出張。店舗・レンタルジム・オンライン・FCT などは除く）は 60%（2026-12-25 に 65% から変更）。
 *   ただし 60% になるのは GLOBAL_LEAD_65_CUSTOMER_IDS のお客さま（Dakin さん・Mai&Kai さん）の回だけ（同日 尚樹「ダキンだけ」、12/24「マイと会も」）。
 *   交通費は込み。その回にも、ほかの英語のお客さまの回と同じく統括の5%が付く（60%＋5%＝65%）。
 * - 統括の手当として、毎月 10,000円（面接・応募者とのやりとり・英語チームのとりまとめを含む）。
 * 店舗・レンタルジムの回は、ほかの人と同じ 45%（場所代を引いてから）。
 */
export const GLOBAL_LEAD_OWN_NO_VENUE_RATE = 0.60; // 2026-12-25 尚樹「ダキンは 60% やけど、プラス 5%」（統括の5%を別に足す＝合わせて65%）
/**
 * 65% にするお客さま（2026-12-23 尚樹「サムはダキンだけ 65%」）。ほかのお客さまの回は、出張でもほかの人と同じ 45%。
 * Dakin さんのお子さんを顧客に登録したら、ここに足す（2026-12-24 尚樹の了承ずみ）。
 */
export const GLOBAL_LEAD_65_CUSTOMER_IDS: readonly string[] = [
  "305aa9f7-c9a8-4b14-92d9-73048f6bf888", // Dakin Ferris
  "aab71362-f7b7-4865-9ef5-9767f73dc322", // Mai&Kai（2026-12-24 尚樹「マイと会も 65% でいいよ」）
];
/**
 * 2027年1月からの統括の5%（2026-12-24 尚樹「ルークとかカラムとか完全に外国人スタッフとして担当しているトレーナーたちのセッションは全部 5% サムに」
 * 「藤島は東京で日本人のお客さんもやる予定。その場合は 5% つかない。サムが藤島にお客さんを渡してセッションさせたらサムにも 5%」「日本語のお客さんの場合はつかない」）。
 * - ここに並べたトレーナー（外国人スタッフ）が担当した通常レッスンは、お客さまが日本語でも英語でも、サムに 5%。
 * - サム本人の回は、英語のお客さま（顧客の「英語の料金を使い始める日」が入っている人）の回だけ 5%。
 * - ここに無いトレーナー（藤島さんなど）の回には、英語のお客さまでも付かない（2026-12-30 尚樹「グローバルチームの回だけにして。他のトレーナーの英語のお客様はよくわからん」。前は英語のお客さまなら付いた）。
 * - サム本人の Dakin さんの回（60%）にも付く（2026-12-25 尚樹「ダキンは 60% やけど、プラス 5%」）。サムがそのお客さまの調整担当なら、二重には付けない。体験・FCT のお客さまには付かない。
 * - 計算のもとは、ほかの役割と同じ（料金 − 場所代が基準を超えた分）。
 */
export const GLOBAL_TEAM_TRAINER_IDS: readonly string[] = [
  "14b4e105-7051-4efb-bcb4-d092b7a933b3", // ルーク
  "2fbab5ad-8c56-4ea2-ac77-dba512aa7ed3", // カラム
  "4b4971b5-34b6-4e87-9691-d2e55f966400", // カール
  "71dcef8e-ba98-4243-a7c7-9da67a1c2fdb", // トーマス（2026-12-25 尚樹「つける」）
  "92d331a9-857b-4a65-bb8f-93462a5bd494", // Andrew Duncan（東京。2026-12-28 尚樹「つけるよ」）
  "6105ffd4-7246-43de-904f-8cb4287cd5cb", // Daniel Frith（東京。2026-12-28 尚樹「つけるよ」）
  "14c33136-28f8-4b2e-981f-b17084e5c692", // Siyabonga Zulu（大阪。2026-12-30 尚樹「つける」）
  "68142523-26d7-474d-a0f0-7159a5040c04", // Axel Gimenez（京都。2026-12-30 尚樹「つける」）
];
/**
 * グローバル手当の月ごとの決まり（2026-12-30 尚樹「40本を超えたら+8%、出張は+10%。ダキンはかわらない。サムも月4本はマスト」）。2027年1月の回から。
 * - 本数：グローバルチーム全員＋統括本人の回（Dakin さんの回・体験・料金をいただいた当日キャンセル・オンラインも数える）。
 * - 本数が BOOST_COUNT 以上の月は、その月の回の手当が 店舗・レンタルジム 8%・出張 10%。オンラインと Dakin さんのご家族の回は 5% のまま。
 * - 上げると会社に残る額がマイナスになる回は、5% のまま（同日「あげるけど、会社がマイナスになるのは困る」）。
 * - 統括本人の担当が MIN_OWN 本に届かない月は、手当（5%・8%・10%）を払わない。本人が担当した回の報酬と、月の手当1万円は払う。
 */
export const GLOBAL_LEAD_BOOST_COUNT = 40;
export const GLOBAL_LEAD_BOOST_ONSITE_RATE = 0.10;
export const GLOBAL_LEAD_BOOST_STORE_RATE = 0.08;
export const GLOBAL_LEAD_MIN_OWN = 4;
/** 統括の月の手当。金額は3か月ごとに相談して見直す（2026-12-30 尚樹） */
export const GLOBAL_LEAD_ALLOWANCE = 10_000;
export const GLOBAL_LEAD_ALLOWANCE_FROM_MONTH = "2027-01";

// 営業歩合率
export const SALES_RATE = {
  individual: 0.10,  // 個人 10%
  corporate:  0.12,  // 法人 12%
} as const;

// 成約ボーナス（2026-11-18 までに体験を受けたお客さまの成約まで。11/19 からは無し）
export const CONTRACT_BONUS = {
  individual: 10_000,  // 個人 10,000円
  corporate:  25_000,  // 法人 25,000円
} as const;

/**
 * 成約ボーナスをやめる日（2026-11-19 尚樹「成約ボーナスいらん」→ はじめ12月からの予定だったが同日「今日からでいい」）。
 * 体験の日（日本時間）がこの日より前なら今までどおり出し、この日以降は出さない。
 * 過去の月の明細は変わらない。営業のごほうびは「入会させたお客さまの売上の10%（法人12%）がずっと」に一本化。
 */
export const CONTRACT_BONUS_END = "2026-11-19";

/** その体験の成約ボーナス（体験の日が CONTRACT_BONUS_END 以降なら 0） */
export function contractBonusFor(customerType: "individual" | "corporate", trialScheduledAt: string): number {
  const jstDate = new Date(new Date(trialScheduledAt).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  if (jstDate >= CONTRACT_BONUS_END) return 0;
  return CONTRACT_BONUS[customerType];
}

/** コースからレッスン単価を返す（未登録は 0） */
export function getLessonFee(course: string | undefined | null): number {
  if (!course) return 0;
  return LESSON_PRICE[course] ?? 0;
}

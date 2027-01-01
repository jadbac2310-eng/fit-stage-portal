// 2027年1月からの報酬（担当トレーナー・獲得者・調整担当・場所代の差し引き）のテスト。2026-12-21 尚樹「進めて」。
// 走らせ方： npm test（ネット・DB につながない）
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const C = await jiti.import("../lib/commissions.ts");
const R = await jiti.import("../lib/commission-roles.ts");

const OWNER = "owner";
const members = [
  { id: OWNER, name: "坂根", isOwner: true }, { id: "luke", name: "ルーク" }, { id: "sam", name: "サム" },
  { id: "aimi", name: "野口" }, { id: "kei", name: "研修中", trainingPay: 3000, trainingFrom: "2026-11-27" },
];
const customers = [
  { id: "a", customerType: "individual" }, { id: "b", customerType: "corporate" },
  { id: "fct", customerType: "individual", salesChannel: "fct", singleSessionPrice: 9900 },
];
// 1月の1回（日本時間の昼）
const L = (o) => ({
  id: o.id ?? `${o.customerId ?? "a"}-${o.scheduledAt ?? "2027-01-10T03:00:00Z"}-${Math.random()}`,
  customerId: "a", customerName: "A", deliveryMode: "onsite", course: "都度", status: "completed",
  scheduledAt: "2027-01-10T03:00:00Z", trainerMemberId: "luke", amount: 9900, ...o,
});
const roles = (o = {}) => ({ ...R.emptyRoleContext(), ...o });
const ctx = (o = {}) => ({ customers, sessionPasses: [], customerPlans: [], lessonFees: { "都度": 9900 }, members, ...o });

const sales = (lessons, c, month = "2027-01") => C.buildSalesEntries(lessons, [], month, c);
const pay = (entries, id, kind) => (entries.find((e) => e.memberId === id)?.lessons ?? []).filter((l) => !kind || l.kind === kind).reduce((s, l) => s + l.commission, 0);

test("担当トレーナーは料金の45%（1円未満切り捨て）", () => {
  assert.equal(C.resolveLessonTrainerPay("luke", L({ amount: 9999 }), ctx()).amount, 4499);
});

test("場所代が基準（2,000円）を超えた分だけ料金から引く", () => {
  // 店舗の利用料 3,000円 → 1,000円を引いて 8,900円の45%
  assert.equal(C.resolveLessonTrainerPay("luke", L({ deliveryMode: "store", storeFee: 3000 }), ctx()).amount, 4005);
  // 2,000円までは引かない
  assert.equal(C.resolveLessonTrainerPay("luke", L({ rentalGymFee: 2000 }), ctx()).amount, 4455);
  // レンタルジム代＋アヴニールも足して数える（1,500＋1,000＝2,500 → 500円引く）
  assert.equal(C.resolveLessonTrainerPay("luke", L({ rentalGymFee: 1500, avenirStoreFee: 1000 }), ctx()).amount, 4230);
});

test("90分のレッスンは基準が 3,000円", () => {
  const l = L({ amount: 13500, rentalGymFee: 3500, endAt: "2027-01-10T04:30:00Z" });
  assert.equal(C.resolveLessonTrainerPay("luke", l, ctx()).amount, R.pct(13000, 45));
});

test("12月までの回は今までどおり（場所代は引かない・四捨五入）", () => {
  const dec = L({ scheduledAt: "2026-12-20T03:00:00Z", storeFee: 5000 });
  assert.equal(C.resolveLessonTrainerPay("luke", dec, ctx()).amount, 4950);
});

test("回数券の1回の料金は切り捨て（1月から）", () => {
  const c = ctx({ sessionPasses: [{ id: "p", price: 104100, totalCount: 11, personCount: 1 }] });
  assert.equal(C.resolveLessonFee(L({ sessionPassId: "p", course: "回数券" }), c), 9463);
  assert.equal(C.resolveLessonFee(L({ sessionPassId: "p", course: "回数券", scheduledAt: "2026-12-20T03:00:00Z" }), c), 9464);
});

test("獲得者は出張10%・店舗5%、調整担当は5%", () => {
  const c = ctx({ roles: roles({
    acquirerByCustomer: { a: "aimi" },
    coordinators: [{ customerId: "a", memberId: "sam", startMonth: "2027-01" }],
  }) });
  const e = sales([L({}), L({ deliveryMode: "store" })], c);
  assert.equal(pay(e, "aimi", "acquirer"), 990 + 495);
  assert.equal(pay(e, "sam", "coordinator"), 495 + 495);
});

test("お客様ごとに決めた獲得者の割合（店舗でも10%）。1月の回から・オンラインには付かない", () => {
  const id = Object.keys(R.ACQUIRER_RATE_BY_CUSTOMER)[0];
  const c = ctx({ customers: [...customers, { id, customerType: "individual", salesMemberId: "aimi" }], roles: roles({ acquirerByCustomer: { [id]: "aimi", a: "aimi" } }) });
  assert.equal(pay(sales([L({ customerId: id, deliveryMode: "store" })], c), "aimi", "acquirer"), 990);
  assert.equal(pay(sales([L({ deliveryMode: "store" })], c), "aimi", "acquirer"), 495); // ほかのお客様は 5% のまま
  assert.equal(pay(sales([L({ customerId: id, deliveryMode: "online" })], c), "aimi"), 0);
  // 12月の回は営業の10%（獲得者と二重にしない）
  assert.equal(pay(sales([L({ customerId: id, deliveryMode: "store", scheduledAt: "2026-12-22T03:00:00Z" })], c, "2026-12"), "aimi"), 990);
});

test("法人も個人と同じ割合。営業の10%・12%は1月から付かない", () => {
  const c = ctx({ customers: customers.map((x) => x.id === "b" ? { ...x, salesMemberId: "aimi" } : x), roles: roles({ acquirerByCustomer: { b: "aimi" } }) });
  const e = sales([L({ customerId: "b" })], c);
  assert.equal(pay(e, "aimi"), 990);
  assert.ok(e.find((x) => x.memberId === "aimi").lessons.every((l) => l.kind === "acquirer"));
});

test("代表（オーナー）が獲得者・調整担当でも払わない", () => {
  const c = ctx({ roles: roles({ acquirerByCustomer: { a: OWNER }, coordinators: [{ customerId: "a", memberId: OWNER, startMonth: "2027-01" }] }) });
  assert.equal(sales([L({})], c).length, 0);
});

test("当日キャンセルで料金をいただいた回は、3人とも払う", () => {
  const l = L({ status: "cancelled_same_day" });
  const c = ctx({ roles: roles({ acquirerByCustomer: { a: "aimi" }, coordinators: [{ customerId: "a", memberId: "sam", startMonth: "2027-01" }] }) });
  assert.equal(C.buildTrainerEntries([l], [], "2027-01", c)[0].total, 4455);
  const e = sales([l], c);
  assert.equal(pay(e, "aimi"), 990);
  assert.equal(pay(e, "sam"), 495);
});

test("オンラインは担当トレーナー70%（場所代は引かない）。獲得者・調整担当は付けない", () => {
  const l = L({ deliveryMode: "online", amount: 5500, rentalGymFee: 5000 });
  assert.equal(C.resolveLessonTrainerPay("luke", l, ctx()).amount, 3850);
  const c = ctx({ roles: roles({ acquirerByCustomer: { a: "aimi" } }) });
  assert.equal(sales([l], c).length, 0);
});

test("研修中は1回3,000円。獲得者・調整担当の分は付ける", () => {
  const l = L({ trainerMemberId: "kei" });
  const c = ctx({ roles: roles({ acquirerByCustomer: { a: "aimi" } }) });
  assert.equal(C.resolveLessonTrainerPay("kei", l, c).amount, 3000);
  assert.equal(pay(sales([l], c), "aimi"), 990);
});

test("FCT のお客様は FCT から入る額をもとに計算する", () => {
  const c = ctx({ fctStores: [{ id: "f1", rate: 45 }] });
  const l = L({ customerId: "fct", amount: undefined, fctStoreId: "f1" });
  const fee = C.resolveLessonFee(l, c);
  assert.ok(fee < 9900);
  assert.equal(C.resolveLessonTrainerPay("luke", l, c).amount, R.pct(fee, 45));
});

test("お客様ごとの個別設定（率・固定額）が先", () => {
  const c = ctx({ trainerRates: [{ memberId: "luke", customerId: "a", rate: 60 }, { memberId: "sam", customerId: "a", rate: 0, fixedAmount: 5400 }] });
  assert.equal(C.resolveLessonTrainerPay("luke", L({}), c).amount, 5940);
  assert.equal(C.resolveLessonTrainerPay("sam", L({ trainerMemberId: "sam" }), c).amount, 5400);
});

test("調整担当は、その月から最新の人（空なら、その月からいない）", () => {
  const h = { coordinators: [
    { customerId: "a", memberId: "sam", startMonth: "2027-01" },
    { customerId: "a", memberId: "aimi", startMonth: "2027-03" },
    { customerId: "a", memberId: null, startMonth: "2027-05" },
  ] };
  assert.equal(R.coordinatorFor("a", "2027-02", h), "sam");
  assert.equal(R.coordinatorFor("a", "2027-04", h), "aimi");
  assert.equal(R.coordinatorFor("a", "2027-05", h), null);
  assert.equal(R.coordinatorFor("a", "2026-12", h), null);
});

test("サムの条件：本人が担当した回が月4回未満なら、調整担当の分は払わない（体験も数える）", () => {
  const base = { acquirerByCustomer: {}, coordinators: [{ customerId: "a", memberId: "sam", startMonth: "2027-01" }], coordMinByMember: { sam: 4 } };
  const own3 = roles({ ...base, ownCounts: { "sam|2027-01": 3 } });
  const own4 = roles({ ...base, ownCounts: { "sam|2027-01": 4 } });
  assert.equal(pay(sales([L({})], ctx({ roles: own3 })), "sam"), 0);
  assert.equal(pay(sales([L({})], ctx({ roles: own4 })), "sam"), 495);
  const agg = R.buildRoleAggregates([
    { customerId: "x", trainerMemberId: "sam", scheduledAt: "2027-01-05T03:00:00Z", kind: "lesson" },
    { customerId: "y", trainerMemberId: "sam", scheduledAt: "2027-01-06T03:00:00Z", kind: "trial" },
  ], []);
  assert.equal(agg.ownCounts["sam|2027-01"], 2);
});

test("達成：お客さま担当は、月100本を超えた月だけ 出張10%・店舗8%（獲得者がいないお客様だけ。2026-12-25）", () => {
  const s = R.DEFAULT_ROLE_SETTINGS;
  assert.equal(s.boostCount, 100);
  const counts = { "2027-01": 99, "2027-02": 100, "2027-03": 150, "2027-04": 10, "2027-05": 120 };
  const st = R.boostStates(counts, "2027-06", s);
  assert.deepEqual(
    ["2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"].map((m) => st[m]),
    [false, true, true, false, true, false],
  );
  const r = roles({ coordinators: [{ customerId: "a", memberId: "aimi2", startMonth: "2027-01" }], coordCounts: { "aimi2|2027-04": 100 } });
  const apr = (o) => L({ scheduledAt: "2027-04-10T03:00:00Z", ...o });
  assert.equal(pay(sales([apr({})], ctx({ roles: r }), "2027-04"), "aimi2"), 990);
  assert.equal(pay(sales([apr({ deliveryMode: "store" })], ctx({ roles: r }), "2027-04"), "aimi2"), R.pct(9900, 8));
  // 100本に届かない月は 5%
  const r99 = roles({ coordinators: [{ customerId: "a", memberId: "aimi2", startMonth: "2027-01" }], coordCounts: { "aimi2|2027-04": 99 } });
  assert.equal(pay(sales([apr({})], ctx({ roles: r99 }), "2027-04"), "aimi2"), 495);
  // 獲得者がいるお客様は 5% のまま
  const r2 = { ...r, acquirerByCustomer: { a: "someone" } };
  assert.equal(pay(sales([apr({})], ctx({ roles: r2 }), "2027-04"), "aimi2"), 495);
});

test("調整本数は、調整担当として付いているお客様の、ほかのトレーナーの回（体験も数える）", () => {
  const coords = [{ customerId: "a", memberId: "sam", startMonth: "2027-01" }];
  const agg = R.buildRoleAggregates([
    { customerId: "a", trainerMemberId: "luke", scheduledAt: "2027-01-05T03:00:00Z", kind: "lesson" },
    { customerId: "a", trainerMemberId: "sam", scheduledAt: "2027-01-06T03:00:00Z", kind: "lesson" },
    { customerId: "a", trainerMemberId: "luke", scheduledAt: "2027-01-07T03:00:00Z", kind: "trial" },
    { customerId: "a", trainerMemberId: "sam", scheduledAt: "2027-01-08T03:00:00Z", kind: "trial" },
    { customerId: "a", trainerMemberId: "luke", scheduledAt: "2026-12-20T03:00:00Z", kind: "trial" },
  ], coords);
  // luke のレッスン1 ＋ luke の体験1。sam 本人が担当の回と、2026年12月までの回は数えない
  assert.equal(agg.coordCounts["sam|2027-01"], 2);
  assert.equal(agg.coordCounts["sam|2026-12"], undefined);
});

test("獲得者：レッスンが無い月が3か月続いたら、その次の月から外れる", () => {
  const months = new Set(["2027-01"]);
  assert.equal(R.acquirerActive(months, "2027-04", 3), true);  // 2・3月が空（2か月）
  assert.equal(R.acquirerActive(months, "2027-05", 3), false); // 2・3・4月が空
  assert.equal(R.acquirerActive(new Set(["2027-01", "2027-04"]), "2027-06", 3), true);
  // 初めての回の月より前は数えない
  assert.equal(R.acquirerActive(new Set(), "2027-01", 3), true);
});

test("月は日本時間で数える（1月1日の朝は1月）", () => {
  assert.equal(C.isoToMonth("2026-12-31T16:00:00Z"), "2027-01");
  assert.equal(C.isoToMonth("2026-12-31T14:59:00Z"), "2026-12");
});

test("設定の表の数字で割合を変えられる", () => {
  const s = R.settingsFromRows([{ key: "trainer_rate", value: "50" }, { key: "unknown", value: 1 }]);
  assert.equal(s.trainerRate, 50);
  assert.equal(s.acquirerOnsiteRate, 10);
  assert.equal(C.resolveLessonTrainerPay("luke", L({}), ctx({ roles: R.emptyRoleContext(s) })).amount, 4950);
});

test("管理者でない人に渡す形：ほかの人の獲得者・調整担当は other に、数は本人の分だけ", async () => {
  const D = await jiti.import("../lib/commission-roles-data.ts");
  const r = roles({
    acquirerByCustomer: { a: "aimi", b: "sam" },
    coordinators: [{ customerId: "a", memberId: "aimi", startMonth: "2027-01" }, { customerId: "b", memberId: null, startMonth: "2027-02" }],
    ownCounts: { "sam|2027-01": 2, "aimi|2027-01": 9 }, coordCounts: { "aimi|2027-01": 5 }, coordMinByMember: { sam: 4, aimi: 1 },
  });
  const v = D.roleContextForViewer(r, "sam", false);
  assert.deepEqual(v.acquirerByCustomer, { a: "other", b: "sam" });
  assert.deepEqual(v.coordinators.map((c) => c.memberId), ["other", null]);
  assert.deepEqual(v.ownCounts, { "sam|2027-01": 2 });
  assert.deepEqual(v.coordCounts, {});
  assert.deepEqual(v.coordMinByMember, { sam: 4 });
  assert.equal(D.roleContextForViewer(r, "sam", true), r);
});

test("12月の調整担当：EARLY_COORDINATOR_FROM の人だけ5%（2026-12-22）", async () => {
  const { rolePaysForLesson, DEFAULT_ROLE_SETTINGS } = await jiti.import("../lib/commission-roles.ts");
  const aimi = "f8f24131-e149-47bb-99d1-cff42d8f9640";
  const ctx = (memberId) => ({
    settings: DEFAULT_ROLE_SETTINGS, acquirerByCustomer: {}, coordMinByMember: {}, activeMonthsByCustomer: {}, coordCounts: {}, ownCounts: {},
    coordinators: [{ customerId: "c1", memberId, startMonth: "2026-12" }],
  });
  const dec = { customerId: "c1", scheduledAt: "2026-12-10T10:00:00Z", place: "onsite", base: 9900 };
  assert.deepEqual(rolePaysForLesson(dec, ctx(aimi)).map((r) => [r.memberId, r.kind, r.rate, r.amount]), [[aimi, "coordinator", 5, 495]]);
  assert.deepEqual(rolePaysForLesson(dec, ctx("someone-else")), []);
  assert.deepEqual(rolePaysForLesson({ ...dec, place: "online" }, ctx(aimi)), []);
  assert.deepEqual(rolePaysForLesson({ ...dec, scheduledAt: "2026-11-10T10:00:00Z" }, ctx(aimi)), []);
});

// ─── サム（グローバルチーム統括）の2027年1月からの条件（2026-12-23 尚樹「65%＋手当1万円でいこう」） ───
const T = await jiti.import("../lib/commissions-types.ts");
const SAM = T.GLOBAL_LEAD_MEMBER_ID;
const samMembers = [...members, { id: SAM, name: "Ancora Samuel" }];
const sctx = (o = {}) => ctx({ members: samMembers, ...o });
const DAKIN = T.GLOBAL_LEAD_65_CUSTOMER_IDS[0];
const LD = (o) => L({ customerId: DAKIN, ...o });

test("統括が自分で担当した、場所代のかからない回は60%（店舗・レンタルジム・オンラインは対象外。2026-12-25 に 65%→60%＋5%）", () => {
  assert.equal(C.resolveLessonTrainerPay(SAM, LD({ trainerMemberId: SAM, amount: 9300 }), sctx()).amount, 5580);
  assert.equal(C.resolveLessonTrainerPay(SAM, LD({ trainerMemberId: SAM, amount: 9300, deliveryMode: "store" }), sctx()).amount, 5580); // 場所の入っていない回も、場所代0円なら60%
  assert.equal(C.resolveLessonTrainerPay(SAM, LD({ trainerMemberId: SAM, amount: 9900, storeId: "st", deliveryMode: "store" }), sctx()).amount, 4455);
  assert.equal(C.resolveLessonTrainerPay(SAM, LD({ trainerMemberId: SAM, amount: 9900, rentalGymId: "g", rentalGymFee: 1500 }), sctx()).amount, 4455);
  // 12月までの回は今までどおり
  assert.equal(C.resolveLessonTrainerPay(SAM, LD({ trainerMemberId: SAM, amount: 9300, scheduledAt: "2026-12-24T03:00:00Z" }), sctx()).amount, 4650);
  // Dakin さん以外のお客さまの出張は、サムでも45%（2026-12-23 尚樹「ダキンだけ」）
  assert.equal(C.resolveLessonTrainerPay(SAM, L({ trainerMemberId: SAM, amount: 9300 }), sctx()).amount, 4185);
  // ほかのトレーナーは45%のまま
  assert.equal(C.resolveLessonTrainerPay("luke", L({ amount: 9300 }), sctx()).amount, 4185);
});

test("サムが Dakin さんの調整担当なら、本人の回もほかの人の回も調整担当の5%（統括の5%とは重ねない）", () => {
  const c = tctx({ roles: roles({ coordinators: [{ customerId: DAKIN, memberId: SAM, startMonth: "2027-01" }] }) });
  const e = sales([LD({ trainerMemberId: SAM, amount: 9300 }), LD({ trainerMemberId: FUJI, amount: 9300 })], c);
  assert.equal(pay(e, SAM, "coordinator"), 930);
  assert.equal(pay(e, SAM, "lead"), 0);
});

test("統括の手当は2027年1月から毎月1万円（12月は無し）", () => {
  assert.equal(pay(sales([], sctx()), SAM, "allowance"), 10000);
  assert.equal(pay(sales([], sctx(), "2026-12"), SAM, "allowance"), 0);
});

// ─── 2027年1月からの統括の5%（2026-12-24 尚樹「外国人スタッフのセッションは全部 5%」「日本語のお客さんの場合はつかない」） ───
const LUKE = T.GLOBAL_TEAM_TRAINER_IDS[0];
const FUJI = "fujishima";
const enCustomers = [...customers, { id: "en", customerType: "individual", englishPriceFrom: "2099-12-31" },
  { id: DAKIN, customerType: "individual", englishPriceFrom: "2099-12-31" }];
const tctx = (o = {}) => ctx({ customers: enCustomers, members: [...samMembers, { id: LUKE, name: "ルーク" }, { id: FUJI, name: "藤島" }], ...o });

// 手当は「統括本人の担当が月4本以上」の月だけ（2026-12-30 尚樹）。本人の4本（日本語のお客さま＝手当は付かない）を足して計算する
const own4 = () => [1, 2, 3, 4].map((d) => L({ trainerMemberId: SAM, customerId: "a", scheduledAt: `2027-01-0${d}T03:00:00Z` }));
const leadPay = (ls, c = tctx(), trials = []) => pay(C.buildSalesEntries([...own4(), ...ls], [], "2027-01", c, trials), SAM, "lead");

test("外国人スタッフ（ルーク・カラム・カール）の回は、日本語のお客さまでもサムに5%", () => {
  assert.equal(leadPay([L({ trainerMemberId: LUKE })], tctx()), 495);
});

test("トーマスさんの回も、ルーク・カラム・カールと同じく日本語のお客さまでもサムに5%（2026-12-25 尚樹「つける」）", () => {
  const TH = "71dcef8e-ba98-4243-a7c7-9da67a1c2fdb";
  assert.ok(T.GLOBAL_TEAM_TRAINER_IDS.includes(TH));
  const c = tctx({ members: [...samMembers, { id: LUKE, name: "ルーク" }, { id: FUJI, name: "藤島" }, { id: TH, name: "トーマス" }] });
  assert.equal(leadPay([L({ trainerMemberId: TH })], c), 495);
});

test("グローバルチームでないトレーナー（藤島さん）の回は、英語のお客さまでもサムに付かない（2026-12-30 尚樹）", () => {
  assert.equal(leadPay([L({ trainerMemberId: FUJI })], tctx()), 0);
  assert.equal(leadPay([L({ trainerMemberId: FUJI, customerId: "en" })], tctx()), 0);
  assert.equal(leadPay([L({ trainerMemberId: SAM })], tctx()), 0); // サム本人でも日本語のお客さまは付かない
});

test("サム本人の Dakin さんの回（60%）にも統括の5%が付く。サムが調整担当のお客さまには重ねない", () => {
  assert.equal(leadPay([LD({ trainerMemberId: SAM, amount: 9300 })], tctx()), 465);
  assert.equal(leadPay([LD({ trainerMemberId: LUKE, amount: 9300 })], tctx()), 465); // グローバルチームの Dakin さんの回も5%
  assert.equal(leadPay([LD({ trainerMemberId: FUJI, amount: 9300 })], tctx()), 0);   // チーム以外の回には付かない
  assert.equal(leadPay([L({ trainerMemberId: SAM, customerId: "en" })], tctx()), 495); // ほかの英語のお客さまは 45%＋5%
  const c = tctx({ roles: roles({ coordinators: [{ customerId: "en", memberId: SAM, startMonth: "2027-01" }] }) });
  assert.equal(leadPay([L({ trainerMemberId: LUKE, customerId: "en" })], c), 0);
});

test("統括の5%も場所代を引いた額から。FCT のお客さまには付かない", () => {
  assert.equal(leadPay([L({ trainerMemberId: LUKE, rentalGymFee: 3000 })], tctx()), R.pct(8900, 5));
  assert.equal(leadPay([L({ trainerMemberId: LUKE, customerId: "fct" })], tctx()), 0);
});

test("統括の5%は体験レッスンにも付く（グローバルチームの体験・サム本人の英語のお客さまの体験）", () => {
  const TL = (o) => ({ id: `t-${Math.random()}`, customerId: "a", customerName: "A", deliveryMode: "onsite", course: null,
    status: "completed", scheduledAt: "2027-01-12T03:00:00Z", createdAt: "2027-01-01T00:00:00Z", trainerMemberId: LUKE, amount: 9900, note: "", ...o });
  const lead = (trials) => leadPay([], tctx(), trials);
  assert.equal(lead([TL({})]), 495);                                   // ルークの体験
  assert.equal(lead([TL({ trainerMemberId: FUJI })]), 0);              // 藤島さん・日本語のお客さまの体験
  assert.equal(lead([TL({ trainerMemberId: FUJI, customerId: "en" })]), 0); // 藤島さん・英語のお客さまの体験
  assert.equal(lead([TL({ trainerMemberId: SAM, customerId: "en" })]), 495); // サム本人・英語のお客さまの体験
  assert.equal(lead([TL({ scheduledAt: "2026-12-20T03:00:00Z" })]), 0); // 12月の体験には付けない
});

test("Mai&Kai さんの回も、サム本人なら60%（＋統括の5%）", () => {
  const MAI = T.GLOBAL_LEAD_65_CUSTOMER_IDS[1];
  assert.equal(C.resolveLessonTrainerPay(SAM, L({ customerId: MAI, trainerMemberId: SAM, amount: 9300 }), sctx()).amount, 5580);
});

// ─── グローバル手当の40本・月4本・マイナスにしない（2026-12-30 尚樹） ───
const many = (n, o = {}) => Array.from({ length: n }, () => L({ trainerMemberId: LUKE, ...o }));

test("本人が月4本に届かない月は、グローバル手当を払わない（月の手当1万円と本人の回の報酬は払う）", () => {
  const e = sales([...own4().slice(0, 3), L({ trainerMemberId: LUKE })], tctx());
  assert.equal(pay(e, SAM, "lead"), 0);
  assert.equal(pay(e, SAM, "allowance"), 10000);
  assert.equal(leadPay([L({ trainerMemberId: LUKE })]), 495);
  // 4本には Dakin さんの回・体験も数える
  const TL = { id: "t", customerId: "a", customerName: "A", deliveryMode: "onsite", course: null, status: "completed",
    scheduledAt: "2027-01-12T03:00:00Z", createdAt: "2027-01-01T00:00:00Z", trainerMemberId: SAM, amount: 9900, note: "" };
  const ls = [LD({ trainerMemberId: SAM, amount: 9300 }), ...own4().slice(0, 2), L({ trainerMemberId: LUKE })];
  assert.equal(pay(C.buildSalesEntries(ls, [], "2027-01", tctx(), [TL]), SAM, "lead"), 465 + 495);
});

test("チーム全員＋本人で40本以上の月は、出張10%・店舗8%。39本なら5%", () => {
  assert.equal(leadPay(many(35)), 35 * 495); // 4＋35＝39本
  assert.equal(leadPay(many(36)), 36 * 990); // 40本（出張）
  assert.equal(leadPay(many(36, { deliveryMode: "store", storeFee: 1000 })), 36 * 792); // 店舗 8%
  assert.equal(leadPay(many(36, { deliveryMode: "online", amount: 5500 })), 36 * 275); // オンラインは5%のまま（本数には数える）
  // チーム以外のトレーナーの回は、本数に数えない・手当も付かない
  assert.equal(leadPay([...many(35), ...Array.from({ length: 5 }, () => L({ trainerMemberId: FUJI, customerId: "en" }))]), 35 * 495);
});

test("40本以上の月も、Dakin さんのご家族は5%のまま。サム本人の英語のお客さまの出張は10%", () => {
  assert.equal(leadPay([...many(36), LD({ trainerMemberId: SAM, amount: 9300 })]) - 36 * 990, 465);
  assert.equal(leadPay([...many(36), L({ trainerMemberId: SAM, customerId: "en", amount: 11000 })]) - 36 * 990, 1100);
});

test("サムが連れてきたお客さまの回も上げる。会社に残る額がマイナスになる回だけ5%のまま", () => {
  const c = tctx({ roles: roles({ acquirerByCustomer: { b: SAM } }) });
  assert.equal(leadPay([...many(36), L({ trainerMemberId: LUKE, customerId: "b", amount: 11000 })], c) - 36 * 990, 1100);
  // 場所代 7,500円：もと 9,900−5,500＝4,400。担当 1,980＋連れてきた分 220 を引いて残り 200円 → 8%（352円）だとマイナスなので5%（220円）
  const dear = { trainerMemberId: LUKE, customerId: "b", deliveryMode: "store", rentalGymFee: 7500 };
  assert.equal(leadPay([...many(36), L(dear)], c) - 36 * 990, 220);
});

test("グローバル手当の月4本：今月の途中は予定も数えて見込みで出す。予定を渡さなければ今までどおり完了だけ（2027-01-01）", async () => {
  const T = await jiti.import("../lib/commissions-types.ts");
  const S = T.GLOBAL_LEAD_MEMBER_ID, D = T.GLOBAL_LEAD_65_CUSTOMER_IDS[0];
  const base = { customers: [{ id: D, customerType: "individual", englishPriceFrom: "2099-12-31" }], members: [{ id: S, name: "S" }], roles: roles() };
  const mk = (i, status = "completed") => L({ id: `d${i}`, customerId: D, trainerMemberId: S, deliveryMode: "store", amount: 9000, status, scheduledAt: `2027-01-${String(i).padStart(2, "0")}T03:00:00Z` });
  const done = [mk(1), mk(2)], planned = [mk(4, "scheduled"), mk(5, "scheduled"), { ...mk(6, "scheduled"), scheduledAt: "2027-02-01T03:00:00Z" }];
  const lp = C.leadPlannedOwnFor([...done, ...planned], [], new Date("2027-01-02T03:00:00Z"));
  assert.deepEqual(lp, { "2027-01": 2 });
  assert.equal(pay(sales(done, ctx(base)), S, "lead"), 0);
  assert.equal(pay(sales(done, ctx({ ...base, leadPlannedOwn: lp })), S, "lead"), 900);
  // 過ぎた月は入れない
  assert.deepEqual(C.leadPlannedOwnFor(planned.slice(0, 2), [], new Date("2027-02-02T03:00:00Z")), {});
});

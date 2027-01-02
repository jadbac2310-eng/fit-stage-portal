// ポータルの入口（middleware.ts）のテスト。Supabase にはつながず、ログインの情報と印は作り物（2027-01-01）
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "gate-"));
globalThis.__gate = { claims: null, fresh: null, lookups: 0 };
writeFileSync(join(dir, "ssr.mjs"), `export const createServerClient = () => ({ auth: { getClaims: async () => ({ data: globalThis.__gate.claims ? { claims: globalThis.__gate.claims } : null }) } });`);
writeFileSync(join(dir, "sb.mjs"), `export const createClient = () => ({ auth: { admin: { getUserById: async () => { globalThis.__gate.lookups++; const u = globalThis.__gate.fresh; return u ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: "x" } }; } } } });`);
const jiti = createJiti(import.meta.url, {
  alias: { "@supabase/ssr": join(dir, "ssr.mjs"), "@supabase/supabase-js": join(dir, "sb.mjs"), "@": resolve(".") },
});
const { middleware } = await jiti.import("../middleware.ts");
const { NextRequest } = await jiti.import("next/server");

async function go(path, { claims = null, fresh = null } = {}) {
  Object.assign(globalThis.__gate, { claims, fresh, lookups: 0 });
  const res = await middleware(new NextRequest(`https://p.example${path}`));
  const loc = res.headers.get("location");
  return { to: loc ? new URL(loc).pathname : null, lookups: globalThis.__gate.lookups };
}
const C = (portal, aal = "aal1") => ({ sub: "u1", aal, app_metadata: portal ? { portal } : {} });
const U = (portal, extra = {}) => ({ id: "u1", app_metadata: portal ? { portal } : {}, ...extra });

test("ログインしていない人はログイン画面へ。公開の受け口は通す", async () => {
  assert.equal((await go("/intake")).to, "/login");
  assert.equal((await go("/api/reserve-webhook")).to, null);
  assert.equal((await go("/survey?t=x")).to, null);
});

test("担当者として登録のないアカウントは、どの画面・API も開けない", async () => {
  for (const p of ["/intake", "/leads", "/master/customers", "/dashboard", "/api/assistant", "/invoices/print"]) {
    assert.equal((await go(p, { claims: C(null), fresh: U(null) })).to, "/login", p);
  }
  assert.equal((await go("/intake", { claims: C(null), fresh: null })).to, "/login");
});

test("担当者は通す。問い合わせは増えない", async () => {
  assert.deepEqual(await go("/intake", { claims: C("staff") }), { to: null, lookups: 0 });
});

test("印を付ける前からのログインは、印を読み直して通す", async () => {
  assert.deepEqual(await go("/schedule", { claims: C(null), fresh: U("staff") }), { to: null, lookups: 1 });
});

test("最初のパスワードのままの人は、決める画面だけ", async () => {
  const s = { claims: C("must_set"), fresh: U("must_set") };
  for (const p of ["/dashboard", "/intake", "/api/assistant"]) assert.equal((await go(p, s)).to, "/first-password", p);
  assert.equal((await go("/first-password", s)).to, null);
  assert.equal((await go("/api/auth/logout", s)).to, null);
  assert.equal((await go("/first-password-x", s)).to, "/first-password");
  assert.equal((await go("/dashboard", { claims: C("must_set"), fresh: U("staff") })).to, null);
});

test("管理者は2段階認証が済むまで /mfa へ", async () => {
  assert.equal((await go("/intake", { claims: C("admin") })).to, "/mfa");
  assert.equal((await go("/mfa", { claims: C("admin") })).to, null);
  assert.equal((await go("/intake", { claims: C("admin", "aal2") })).to, null);
});

test("止めたアカウントは入れない", async () => {
  assert.equal((await go("/dashboard", { claims: C(null), fresh: U("staff", { banned_until: "2099-01-01T00:00:00Z" }) })).to, "/login");
});

test("受付の担当（サム・野口）も、2段階認証が済むまで /mfa へ", async () => {
  assert.equal((await go("/leads", { claims: C("staff_mfa") })).to, "/mfa");
  assert.equal((await go("/mfa", { claims: C("staff_mfa") })).to, null);
  assert.deepEqual(await go("/leads", { claims: C("staff_mfa", "aal2") }), { to: null, lookups: 0 });
});

test("だれに2段階認証が要るか", async () => {
  const { portalStateFor } = await jiti.import("../lib/portal-state.ts");
  const { needsMfa } = await jiti.import("../lib/members.ts");
  const sam = { id: "cf37ac25-d239-4173-9a99-d9b4791dd483", isAdmin: false }, aimi = { id: "f8f24131-e149-47bb-99d1-cff42d8f9640", isAdmin: false };
  const other = { id: "x", isAdmin: false }, admin = { id: "y", isAdmin: true };
  assert.deepEqual([sam, aimi, other, admin].map(portalStateFor), ["staff_mfa", "staff_mfa", "staff", "admin"]);
  assert.deepEqual([sam, aimi, other, admin].map((m) => needsMfa(m, false)), [true, true, false, true]);
  assert.equal(needsMfa(sam, true), false);
});

test("設定の途中で画面が読み直されても、続きから入れられる", async () => {
  const { pendingFactorId, deviceOf, groupKey } = await jiti.import("../lib/mfa-setup.ts");
  const now = Date.parse("2027-01-02T12:00:00Z"), at = (min) => new Date(now - min * 60000).toISOString();
  const f = (id, status, min) => ({ id, factor_type: "totp", status, created_at: at(min) });
  assert.equal(pendingFactorId([f("old", "unverified", 90), f("a", "unverified", 20), f("b", "unverified", 5)], now), "b");
  assert.equal(pendingFactorId([f("old", "unverified", 90), f("v", "verified", 1)], now), null);
  assert.equal(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)"), "iphone");
  assert.equal(deviceOf("Mozilla/5.0 (Linux; Android 15)"), "android");
  assert.equal(deviceOf("Mozilla/5.0 (Macintosh; Intel Mac OS X)"), "pc");
  assert.equal(groupKey("ABCDEFGHIJ"), "ABCD EFGH IJ");
});

// ポータルのパスワードの決まり（12文字以上など）のテスト
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const P = await jiti.import("../lib/password-rules.ts");

test("12文字未満・同じ文字だけ・メールの一部・推測されやすいものは使えない", () => {
  assert.match(P.passwordProblem("short-pass1"), /12文字以上/);
  assert.match(P.passwordProblem("aaaaaaaaaaaaaa"), /同じ文字/);
  assert.match(P.passwordProblem("taro.yamada-2026!", "taro.yamada@example.com"), /メールアドレス/);
  assert.match(P.passwordProblem("fitstage-portal-01"), /推測/);
  assert.equal(P.passwordProblem("blue-kettle-river-73"), null);
});

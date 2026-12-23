// ポータルのパスワードの決まり（12文字以上など）のテスト
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const P = await jiti.import("../lib/password-rules.ts");

test("1文字以上なら何でも使える（2026-12-23 尚樹「数字1文字でも何でも OK」）", () => {
  assert.match(P.passwordProblem(""), /入力/);
  assert.equal(P.passwordProblem("0"), null);
  assert.equal(P.passwordProblem("000000"), null);
  assert.equal(P.passwordProblem("taro", "taro@example.com"), null);
});

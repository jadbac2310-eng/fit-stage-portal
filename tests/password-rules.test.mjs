// ポータルのパスワードの決まりのテスト（2027-01-01：最初は 123456 でよい・本人が決めるものは強く）
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const P = await jiti.import("../lib/password-rules.ts");

test("管理者が付ける最初のパスワードは、6文字以上なら何でもよい", () => {
  assert.equal(P.initialPasswordProblem("123456"), null);
  assert.equal(P.initialPasswordProblem("000000"), null);
  assert.match(P.initialPasswordProblem("1234"), /6文字以上/);
  assert.match(P.initialPasswordProblem(""), /入力/);
});

test("本人が決めるパスワードは、すぐ当てられるものを断る", () => {
  for (const bad of ["", "123456", "abc12", "aaaaaaaa", "19940101", "12345678", "abcdefgh", "password1", "FitStage2027", "sampletaro99"]) {
    assert.notEqual(P.passwordProblem(bad, "sampletaro@example.com"), null, bad);
  }
  for (const ok of ["umi-to-yama7", "Kome3byou", "blue river 42"]) {
    assert.equal(P.passwordProblem(ok, "sampletaro@example.com"), null, ok);
  }
});

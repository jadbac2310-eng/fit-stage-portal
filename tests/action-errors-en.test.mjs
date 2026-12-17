// 保存のエラーの文の英語のテスト（2026-12-17）。
// 走らせ方： npm test
// actions.ts と lib/ に書いてある日本語のエラーの文を全部拾い、辞書に英語があるかを確かめる。
// 新しいエラーの文を足したら、lib/action-errors-en.ts にも英語を足す（足し忘れるとここで落ちる）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { toEnglishError } = await jiti.import("../lib/action-errors-en.ts");

const FALLBACK = "Couldn't complete this.";

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

/** new ActionError("…") と、actions.ts の error: "…" の日本語（${} の入らない文だけ） */
function collect() {
  const files = [...walk("app"), ...walk("lib")];
  const found = new Set();
  for (const f of files) {
    const s = readFileSync(f, "utf8");
    for (const m of s.matchAll(/new ActionError\(\s*"([^"]+)"/g)) found.add(m[1]);
    for (const m of s.matchAll(/\?\s*"(データベースの準備がまだです[^"]+)"/g)) found.add(m[1]);
    for (const m of s.matchAll(/:\s*"(データベースの準備がまだです[^"]+)"\)/g)) found.add(m[1]);
    if (/actions\.ts$/.test(f)) {
      for (const m of s.matchAll(/localizeError\("([^"]+)"\)/g)) found.add(m[1]);
    }
  }
  return [...found].filter((t) => /[\u3040-\u30ff\u3400-\u9fff]/.test(t));
}

test("拾ったエラーの文は、全部英語がある", () => {
  const all = collect();
  assert.ok(all.length > 80, `拾えた文が少なすぎる（${all.length}）`);
  const missing = all.filter((t) => toEnglishError(t).startsWith(FALLBACK));
  assert.deepEqual(missing, []);
});

test("中身の変わる文", () => {
  assert.equal(
    toEnglishError("回数券の残数が足りません（残り1回・必要3回）。登録する件数を減らすか、回数券を追加してください。"),
    "Not enough sessions left on the pass (1 left, 3 needed). Add fewer lessons or add a new pass.",
  );
  assert.equal(
    toEnglishError("処理に失敗しました。時間をおいて試すか、管理者に連絡してください（コード: 23505）"),
    "Something went wrong. Please try again later or contact an admin. (code: 23505)",
  );
  assert.equal(
    toEnglishError("処理に失敗しました。時間をおいて試すか、管理者に連絡してください"),
    "Something went wrong. Please try again later or contact an admin.",
  );
  assert.equal(toEnglishError("3分前にこのお客様へ確定メールを送っています。もう一度送りますか？"),
    "You sent the confirmation email to this client 3 min ago. Send it again?");
  assert.equal(toEnglishError("ついさっきこのお客様へ確定メールを送っています。もう一度送りますか？"),
    "You sent the confirmation email to this client just now. Send it again?");
  assert.equal(toEnglishError("訪問日の形式が正しくありません"), "The format of \"訪問日\" is not correct.");
});

test("辞書に無い文は、日本語を添えて返す・英語の文はそのまま", () => {
  assert.equal(toEnglishError("見たことのない文です"), `${FALLBACK} (見たことのない文です)`);
  assert.equal(toEnglishError("duplicate key value"), "duplicate key value");
  assert.equal(toEnglishError(""), "");
});

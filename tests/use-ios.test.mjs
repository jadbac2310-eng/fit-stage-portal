import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const { isIosDevice } = await createJiti(import.meta.url).import("../lib/use-ios.ts");

test("iPhone・iPad だけを見分ける（iPad は Mac と名乗る）", () => {
  assert.equal(isIosDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5), true);
  assert.equal(isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5), true);
  assert.equal(isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0), false);
  assert.equal(isIosDevice("Mozilla/5.0 (Linux; Android 15)", 5), false);
  assert.equal(isIosDevice("Mozilla/5.0 (Windows NT 10.0)", 10), false);
});

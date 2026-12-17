/**
 * サーバーアクション用の runAction（サーバー専用）。
 * 中身は `lib/action-result.ts` の runAction と同じで、ポータルを英語にしている人には
 * エラーの文を英語にして返す（`lib/action-errors-en.ts`）。
 * `lib/action-result.ts` は画面（ブラウザ）からも読むので、cookie を読むこちらは別のファイルにした。
 */
import { runAction as runActionJa, type ActionResult } from "./action-result";
import { toEnglishError } from "./action-errors-en";
import { getLang } from "./i18n-server";

export { ActionError, type ActionResult } from "./action-result";

/** その人の言語でエラーの文を返す（日本語の人にはそのまま）。 */
export async function localizeError(ja: string): Promise<string> {
  return (await getLang()) === "en" ? toEnglishError(ja) : ja;
}

export async function runAction(body: () => Promise<void>): Promise<ActionResult> {
  const r = await runActionJa(body);
  if (r.ok) return r;
  return { ok: false, error: await localizeError(r.error) };
}

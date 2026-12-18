import { createAdminClient } from "./supabase";

/**
 * ログインの失敗の回数（2026-12-18〜。表 login_attempts）。
 * 15分の中で、同じ IP から5回・同じメールに10回失敗したら、15分止める。
 * 表が読めないとき（SQL をまだ流していない等）は、サーバーの一時的な記憶で数える（前と同じ動き）。
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_IP = 5;
const MAX_PER_EMAIL = 10;

const memory = new Map<string, { count: number; firstAt: number }>();

function memoryBlocked(ip: string): boolean {
  const r = memory.get(ip);
  return !!r && Date.now() - r.firstAt <= WINDOW_MS && r.count >= MAX_PER_IP;
}
function memoryFail(ip: string): void {
  const now = Date.now();
  const r = memory.get(ip);
  if (!r || now - r.firstAt > WINDOW_MS) memory.set(ip, { count: 1, firstAt: now });
  else r.count += 1;
}

export async function isLoginBlocked(ip: string, email: string): Promise<boolean> {
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const db = createAdminClient();
  const e = email.trim().toLowerCase();
  const [byIp, byEmail] = await Promise.all([
    db.from("login_attempts").select("id", { count: "exact", head: true }).eq("ip", ip).gte("at", since),
    e ? db.from("login_attempts").select("id", { count: "exact", head: true }).eq("email", e).gte("at", since) : Promise.resolve({ count: 0, error: null }),
  ]);
  if (byIp.error || byEmail.error) return memoryBlocked(ip);
  return (byIp.count ?? 0) >= MAX_PER_IP || (byEmail.count ?? 0) >= MAX_PER_EMAIL;
}

export async function recordLoginFailure(ip: string, email: string): Promise<void> {
  memoryFail(ip);
  const db = createAdminClient();
  await db.from("login_attempts").insert({ ip, email: email.trim().toLowerCase().slice(0, 200) });
  // 古い記録を片づける（1日より前）
  await db.from("login_attempts").delete().lt("at", new Date(Date.now() - 24 * 3600 * 1000).toISOString());
}

/** ログインできたら、その IP の失敗を消す（メールの分は残す：別の IP からの総当たりを数えるため） */
export async function clearLoginFailures(ip: string): Promise<void> {
  memory.delete(ip);
  await createAdminClient().from("login_attempts").delete().eq("ip", ip);
}

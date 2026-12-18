import crypto from "crypto";

/**
 * WhatsApp の受け口（/api/whatsapp/webhook）の合言葉（?key=）。2026-12-18。
 * 360dialog（WhatsApp の業者）から回してもらうときに使う（360dialog は Meta の署名を付けないため）。
 * Vercel に WHATSAPP_WEBHOOK_KEY があればそれ、無ければ CRON_SECRET に用途名を混ぜて作る（新しい環境変数を足さずに済むように）。
 * 合言葉はチャットに出さず、管理者だけが新規のお客さまの画面（「WhatsApp をつなぐ」）でコピーする。
 */
export function whatsappWebhookKey(): string | undefined {
  const own = process.env.WHATSAPP_WEBHOOK_KEY?.trim();
  if (own) return own;
  const base = process.env.CRON_SECRET;
  if (!base) return undefined;
  return crypto.createHmac("sha256", base).update("fit-stage:whatsapp-webhook").digest("hex").slice(0, 40);
}

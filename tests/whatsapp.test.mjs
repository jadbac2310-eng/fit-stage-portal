// WhatsApp の Webhook を読む「計算だけ」の部分のテスト（ネット・DB につながない。番号・名前は作り物）。
// 走らせ方： npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const W = await jiti.import("../lib/whatsapp-logic.ts");

const BIZ = "81600000000";
const CUST = "447700900000";

test("お客さまから届いたメッセージ（messages）を読む", () => {
  const rows = W.parseWhatsappWebhook({
    entry: [{ changes: [{ field: "messages", value: {
      metadata: { display_phone_number: "+81 6-0000-0000" },
      contacts: [{ wa_id: CUST, profile: { name: "Alex Sample" } }],
      messages: [
        { id: "wamid.1", from: CUST, timestamp: "1797500000", type: "text", text: { body: "Hi, do you have English-speaking trainers?" } },
        { id: "wamid.2", from: CUST, timestamp: "1797500100", type: "image", image: { caption: "my gym" } },
        { id: "wamid.3", from: CUST, timestamp: "1797500200", type: "audio" },
      ],
      statuses: [{ id: "wamid.x", status: "read" }],
    } }] }],
  });
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r) => r.direction), ["in", "in", "in"]);
  assert.equal(rows[0].wa_id, CUST);
  assert.equal(rows[0].profile_name, "Alex Sample");
  assert.equal(rows[0].text, "Hi, do you have English-speaking trainers?");
  assert.equal(rows[0].business_phone, BIZ);
  assert.equal(rows[0].sent_at, new Date(1797500000 * 1000).toISOString());
  assert.equal(rows[1].text, "my gym");
  assert.equal(rows[2].text, null);
});

test("アプリからこちらが送った返信（smb_message_echoes）と過去のやりとり（history）を読む", () => {
  const rows = W.parseWhatsappWebhook({
    entry: [{ changes: [
      { field: "smb_message_echoes", value: { message_echoes: [{ id: "wamid.e1", from: BIZ, to: CUST, timestamp: "1797500300", type: "text", text: { body: "Yes! Sam can help." } }] } },
      { field: "history", value: { history: [{ threads: [{ id: CUST, messages: [
        { id: "wamid.h1", from: CUST, timestamp: "1797400000", type: "text", text: { body: "Hello" } },
        { id: "wamid.h2", from: BIZ, timestamp: "1797400100", type: "text", text: { body: "Hello, this is FIT STAGE" } },
      ] }] }] } },
    ] }],
  });
  assert.deepEqual(rows.map((r) => [r.wa_message_id, r.wa_id, r.direction]), [
    ["wamid.e1", CUST, "out"], ["wamid.h1", CUST, "in"], ["wamid.h2", CUST, "out"],
  ]);
});

test("分からない形・番号の無いものは飛ばす", () => {
  assert.deepEqual(W.parseWhatsappWebhook(null), []);
  assert.deepEqual(W.parseWhatsappWebhook({ entry: [{ changes: [{ field: "account_update", value: {} }] }] }), []);
  assert.deepEqual(W.parseWhatsappWebhook({ entry: [{ changes: [{ field: "messages", value: { messages: [{ from: CUST }] } }] }] }), []);
});

test("Meta の署名を確かめる", () => {
  const raw = JSON.stringify({ a: 1 });
  const sig = "sha256=" + crypto.createHmac("sha256", "s3cret").update(raw).digest("hex");
  assert.equal(W.verifyMetaSignature("s3cret", raw, sig), true);
  assert.equal(W.verifyMetaSignature("other", raw, sig), false);
  assert.equal(W.verifyMetaSignature(undefined, raw, sig), false);
  assert.equal(W.verifyMetaSignature("s3cret", raw, null), false);
  assert.equal(W.verifyMetaSignature("s3cret", raw + " ", sig), false);
  assert.equal(W.safeEqual("abc", "abc"), true);
  assert.equal(W.safeEqual("abc", undefined), false);
});

test("番号の見せ方と、番号ごとのまとめ", () => {
  assert.equal(W.formatWaPhone("819012345678"), "090-1234-5678");
  assert.equal(W.formatWaPhone(CUST), "+447700900000");
  const g = W.groupWaLeads([
    { wa_id: CUST, direction: "in", profile_name: "Alex", text: "Hi", sent_at: "2026-12-10T01:00:00Z" },
    { wa_id: CUST, direction: "out", profile_name: null, text: "Hello!", sent_at: "2026-12-10T02:00:00Z" },
    { wa_id: CUST, direction: "in", profile_name: null, text: "Price?", sent_at: "2026-12-11T01:00:00Z" },
    { wa_id: "819000000000", direction: "out", profile_name: null, text: "Reminder", sent_at: "2026-12-11T01:00:00Z" },
  ]);
  assert.equal(g.length, 1); // こちらから送っただけの番号は入れない
  assert.equal(g[0].name, "Alex");
  assert.equal(g[0].firstText, "Hi");
  assert.equal(g[0].lastInMs, Date.parse("2026-12-11T01:00:00Z"));
  assert.equal(g[0].lastOutMs, Date.parse("2026-12-10T02:00:00Z"));
  assert.deepEqual(g[0].outTimes, [Date.parse("2026-12-10T02:00:00Z")]);
});

test("YCloud の形（届いた・アプリから送った・グループは読まない）", () => {
  assert.equal(W.isYcloudWebhook({ type: "whatsapp.inbound_message.received" }), true);
  assert.equal(W.isYcloudWebhook({ entry: [] }), false);
  const inb = W.parseYcloudWebhook({
    id: "evt_1", type: "whatsapp.inbound_message.received", apiVersion: "v2",
    whatsappInboundMessage: { id: "m1", wamid: "wamid.y1", from: "+" + CUST, to: "+" + BIZ, customerProfile: { name: "Alex" },
      sendTime: "2026-12-18T01:00:00.000Z", type: "text", text: { body: "Hello from YCloud" } },
  });
  assert.deepEqual(inb.map((r) => [r.wa_message_id, r.wa_id, r.direction, r.profile_name, r.text, r.business_phone]),
    [["wamid.y1", CUST, "in", "Alex", "Hello from YCloud", BIZ]]);
  const echo = W.parseYcloudWebhook({
    type: "whatsapp.smb.message.echoes",
    whatsappMessage: { id: "m2", wamid: "wamid.y2", from: "+" + BIZ, to: "+" + CUST, type: "text", text: { body: "Hi!" }, sendTime: "2026-12-18T01:05:00.000Z" },
  });
  assert.deepEqual(echo.map((r) => [r.wa_id, r.direction, r.text]), [[CUST, "out", "Hi!"]]);
  assert.deepEqual(W.parseYcloudWebhook({ type: "whatsapp.group.inbound_message.received", whatsappInboundMessage: { wamid: "g", from: CUST } }), []);
  assert.deepEqual(W.parseYcloudWebhook({ type: "whatsapp.smb.history", phase: 1, progress: 50 }), []);
});

test("届いてすぐの自動の返事は、返信として数えない", () => {
  const g = W.groupWaLeads([
    { wa_id: CUST, direction: "in", profile_name: "Alex", text: "Hi", sent_at: "2026-12-21T03:45:20Z" },
    { wa_id: CUST, direction: "out", profile_name: null, text: "Thanks for contacting us!", sent_at: "2026-12-21T03:45:21Z" },
  ]);
  assert.equal(g.length, 1);
  assert.equal(g[0].lastOutMs, undefined);
  assert.deepEqual(g[0].outTimes, []);
  const h = W.groupWaLeads([
    { wa_id: CUST, direction: "in", profile_name: "Alex", text: "Hi", sent_at: "2026-12-21T03:45:20Z" },
    { wa_id: CUST, direction: "out", profile_name: null, text: "Thanks for contacting us!", sent_at: "2026-12-21T03:45:21Z" },
    { wa_id: CUST, direction: "out", profile_name: null, text: "Sam here", sent_at: "2026-12-21T04:10:00Z" },
  ]);
  assert.deepEqual(h[0].outTimes, [Date.parse("2026-12-21T04:10:00Z")]);
});

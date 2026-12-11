// お客様用の公式LINEに届いたメッセージ（2026-12-11）。画面の部品からも読むので DB を巻き込まない型だけ。

/** お客様用の公式LINE。スタッフ通知用のアカウント（/api/line/webhook）とは別 */
export const LINE_INBOX_ACCOUNTS = {
  store:  { ja: "店舗のLINE", en: "Studio LINE" },
  onsite: { ja: "出張のLINE", en: "On-site LINE" },
} as const;

export type LineInboxAccount = keyof typeof LINE_INBOX_ACCOUNTS;

export function isLineInboxAccount(v: string): v is LineInboxAccount {
  return Object.prototype.hasOwnProperty.call(LINE_INBOX_ACCOUNTS, v);
}

export type LineInboxMessage = {
  id:          string;
  account:     LineInboxAccount;
  lineUserId?: string;
  displayName?: string;
  type:        string;
  text?:       string;
  sentAt:      string;
};

/** テキスト以外の種類の表示 */
export function lineMessageTypeLabel(type: string, en: boolean): string {
  const ja: Record<string, string> = { image: "［画像］", video: "［動画］", audio: "［音声］", file: "［ファイル］", sticker: "［スタンプ］", location: "［位置情報］" };
  const eng: Record<string, string> = { image: "[Image]", video: "[Video]", audio: "[Audio]", file: "[File]", sticker: "[Sticker]", location: "[Location]" };
  return (en ? eng[type] : ja[type]) ?? `［${type}］`;
}

// メールの受信箱（/mail-inbox。2026-12-13）の、画面に渡す形。画面の部品からも読むので、Gmail につなぐ処理は巻き込まない。
import type { MailKind, ThreadFlags } from "./mail-inbox-classify";

export type { MailKind, ThreadFlags } from "./mail-inbox-classify";

/** 画面に渡す1通（ブラウザに送るのはこれだけ。ヘッダー・ラベル・添付の中身は送らない） */
export interface MailMessageView {
  id: string;
  /** 届いた・送った時刻（ISO） */
  at: string;
  kind: MailKind;
  /** 差出人の名前（無ければアドレス）。こちらのメールは空 */
  fromName: string;
  /** 差出人のアドレス。こちらのメールは空（設定のアドレスを画面に出さない） */
  fromAddress: string;
  /** こちらのメールの宛先（名前かアドレス） */
  toLabel: string;
  subject: string;
  text: string;
  /** 本文を途中で切った（長い・大きい） */
  truncated: boolean;
  /** 添付のファイル名（中身は取っていない） */
  attachments: string[];
}

/** 画面に渡す1スレッド */
export interface MailThreadView {
  id: string;
  subject: string;
  /** いちばん新しい1通の時刻（ISO） */
  lastAt: string;
  /** 一覧に出す差出人（届いたメールのうち、いちばん新しい人。こちらから送っただけのときは宛先） */
  who: string;
  /** 一覧に出す本文の最初の1〜2行 */
  snippet: string;
  flags: ThreadFlags;
  /** 古い順 */
  messages: MailMessageView[];
}

/** つながらなかった理由 */
export type MailInboxFailure =
  | "not_configured"   // STORE_GMAIL_USER / STORE_GMAIL_APP_PASSWORD が無い
  | "auth"             // ログインに失敗（アプリパスワードが違う・2段階認証がオフ）
  | "imap_disabled"    // Gmail の IMAP が使えない
  | "timeout"          // 時間切れ
  | "network"          // Gmail に届かない
  | "unknown";

export type MailInboxTab = "all" | "people" | "english" | "recruit" | "auto";

/** タブに当てはまるか */
export function inTab(flags: ThreadFlags, tab: MailInboxTab): boolean {
  if (tab === "people") return flags.people;
  if (tab === "english") return flags.english;
  if (tab === "recruit") return flags.recruit;
  if (tab === "auto") return flags.auto;
  return true;
}

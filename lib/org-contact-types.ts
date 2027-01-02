// 組織図で人を押したときの連絡先（2027-01-02）。画面（ブラウザ）からも読む型と計算だけ。DB を読むのは org-contact.ts。

export interface OrgContact {
  /** 本人の LINE。ID（例：egg-sample）か、友だち追加のリンク */
  line?: string;
  phone?: string;
  email?: string;
  /** 「エリア・時間帯」に入れた文（連絡する前に見るため） */
  areas?: string;
  hours?: string;
  note?: string;
}

const LINE_HOSTS = ["line.me", "lin.ee", "page.line.me", "liff.line.me"];

/** 入力をそろえる。リンクは LINE のものだけ通す。ID は半角の英数字と . _ - だけ。違うものは undefined */
export function normalizeLineContact(raw: string): string | undefined {
  const s = raw.trim().replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  if (!s) return undefined;
  if (/^(https?:\/\/|line\.me\/|lin\.ee\/)/i.test(s)) {
    try {
      const u = new URL(/^https?:/i.test(s) ? s : `https://${s}`);
      return LINE_HOSTS.includes(u.hostname.toLowerCase()) ? `https://${u.hostname.toLowerCase()}${u.pathname}${u.search}` : undefined;
    } catch { return undefined; }
  }
  const id = s.replace(/^(?:LINE\s*)?ID\s*[:：]?\s*/i, "").replace(/^~/, "");
  return /^@?[A-Za-z0-9._-]{2,40}$/.test(id) ? id : undefined;
}

/** 押したら LINE が開くリンク。ID は友だち追加の画面（本人が「ID で追加」を許していれば出る） */
export function lineHref(v?: string): string | undefined {
  const n = v ? normalizeLineContact(v) : undefined;
  if (!n) return undefined;
  if (n.startsWith("https://")) return n;
  return n.startsWith("@") ? `https://line.me/R/ti/p/${encodeURIComponent(n)}` : `https://line.me/ti/p/~${encodeURIComponent(n)}`;
}

export function isLineId(v?: string): boolean {
  return !!v && !v.startsWith("https://");
}

/** 電話・SMS のリンクに使う形（数字と先頭の + だけ） */
export function dialNumber(v?: string): string | undefined {
  const s = (v ?? "").replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
  return s.replace(/\D/g, "").length >= 9 ? s : undefined;
}

// 画面（ブラウザ）からも読む型と選択肢。サーバー用のつながりを持つ member-private.ts とは分けておく。
export interface MemberPrivate {
  postalCode?: string;
  address?: string;
  phone?: string;
  bankName?: string;
  bankBranch?: string;
  /** 普通・当座など */
  bankAccountType?: string;
  bankAccountNumber?: string;
  /** 口座名義（カタカナ） */
  bankAccountHolder?: string;
}

export const BANK_ACCOUNT_TYPES = ["普通", "当座", "貯蓄"] as const;

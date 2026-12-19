/** 確認事項への同意の記録（HPのフォームから届く。2026-11-30） */
export type ConsentRecord = {
  id: string;
  /** 同意した日時（フォームが届いた時刻） */
  agreedAt: string;
  customerId?: string;
  fullName: string;
  email?: string;
  phoneNumber?: string;
  /** レッスンを受ける方の生年月日（YYYY-MM-DD。同意ボタンで 2026-12-19〜） */
  dateOfBirth?: string;
  /** どのフォームか（体験予約／英語の初回フォーム／入会（店舗）など） */
  form: string;
  language?: string;
  /** 確認事項の版（制定日・改定日） */
  consentVersion?: string;
  /** 持病・ケガなどの申告（あり／なし） */
  healthAnswer?: string;
  healthDetail?: string;
  applicationId?: string;
};

export type NewConsentRecord = Omit<ConsentRecord, "id" | "agreedAt"> & { agreedAt?: string };

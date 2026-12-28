/**
 * 個人予定の色＝予定の種類（2026-12-28 尚樹「色とともに文字でこのカテゴリーは何みたいなのを付け足して。色がバラバラ」）。
 * 並びは、選ぶ欄と色の説明に出る順。**色を足す・意味を変えるときは EVENT_COLOR_NAME も直す。**
 * 自動で入る予定の色：トレーナー応募の面談＝red（lib/pipeline.ts）／やること＝teal（tasks/actions.ts）／
 * ホテル営業の訪問＝red・電話＝teal・ほか＝gray（sales/actions.ts）。
 */
export const EVENT_COLORS = ["blue", "purple", "red", "amber", "pink", "teal", "green", "gray"] as const;
export type EventColor = (typeof EVENT_COLORS)[number];

/** 色の名前［日本語, 英語］。画面では色の丸と一緒に必ずこの名前を出す */
export const EVENT_COLOR_NAME: Record<EventColor, [string, string]> = {
  blue:   ["パーソナル", "Personal training"],
  purple: ["体験レッスン", "Trial lesson"],
  red:    ["面談・ミーティング", "Meeting / interview"],
  amber:  ["業務・ほかの仕事", "Tasks / other work"],
  pink:   ["研修", "Training (staff)"],
  teal:   ["やること・連絡", "To-do / follow-up"],
  green:  ["プライベート", "Private"],
  gray:   ["その他", "Other"],
};

export function normalizeColor(value: string | null | undefined): EventColor {
  return (EVENT_COLORS as readonly string[]).includes(value ?? "") ? (value as EventColor) : "blue";
}

export interface PersonalEvent {
  id:         string;
  memberId:   string;
  memberName: string;
  title:      string;
  allDay:     boolean;
  startAt:    string;
  endAt?:     string;
  location?:  string;
  memo?:      string;
  color:      EventColor;
  participantIds: string[];
  notify:     boolean;   // 参加者へLINE通知するか
  isPrivate:  boolean;   // 非公開（作成者と参加者のみ表示）
  /** 予定を入れた人（他の人のスケジュールに入れたとき memberId と違う）。列が無いDBでは空 */
  createdById?: string;
  updatedById?: string;
  createdAt:  string;
  updatedAt:  string;
}

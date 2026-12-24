import type { LucideIcon } from "lucide-react";
import { Compass, Building2, ScrollText, ListChecks, Sprout, FolderOpen } from "lucide-react";

/**
 * ビジョン・ルール（ハンドブック）の章立て。
 *
 * フォルダは誰でも作れるので、決まった章は順番と英語の小見出しをここで持ち、
 * それ以外のフォルダは後ろに「その他」として並べる。
 * 色は HP と同じ 金（#C9A84C）を差し色に使い、章ごとには分けない（分けると安っぽくなる）。
 */
export interface Chapter {
  /** フォルダ名（= wiki_pages.folder） */
  folder: string;
  /** 表紙・目次で添える英語の小見出し */
  label: string;
  /** ひとこと */
  lead: string;
  /** ひとことの英語（英語の画面で出す） */
  leadEn?: string;
  /** 章の名前の英語（英語の画面で出す） */
  titleEn?: string;
  icon: LucideIcon;
}

export const CHAPTERS: Chapter[] = [
  { folder: "ビジョン",   label: "VISION",      lead: "私たちは何者で、どこへ向かうのか", leadEn: "Who we are and where we're going", titleEn: "Vision", icon: Compass },
  { folder: "会社のこと", label: "COMPANY",     lead: "基本情報・サービス・店舗・トレーナー", leadEn: "Basics, services, studios, trainers", titleEn: "About the company", icon: Building2 },
  { folder: "ルール",     label: "RULES",       lead: "お客さまとの約束、仲間との約束", leadEn: "Our promises to clients and to each other", titleEn: "Rules", icon: ScrollText },
  { folder: "手順",       label: "HOW WE WORK", lead: "迷ったときに開く、やり方", leadEn: "How to do things, when you're not sure", titleEn: "How we work", icon: ListChecks },
  { folder: "育成",       label: "GROWTH",      lead: "トレーナーとして、どう伸びていくか", leadEn: "How to grow as a trainer", titleEn: "Growth", icon: Sprout },
];

export const FALLBACK_CHAPTER: Omit<Chapter, "folder"> = {
  label: "OTHERS", lead: "", icon: FolderOpen,
};

export function chapterOf(folder: string): Chapter {
  return CHAPTERS.find((c) => c.folder === folder) ?? { folder, ...FALLBACK_CHAPTER };
}

/** 決まった章を先に、それ以外は元の順で後ろに */
export function orderFolders(folders: string[]): string[] {
  const rank = new Map(CHAPTERS.map((c, i) => [c.folder, i]));
  return [...folders].sort((a, b) => (rank.get(a) ?? 99) - (rank.get(b) ?? 99));
}

/** 表紙に載せる言葉。HPの会社概要と同じ（ここだけ変えると食い違うので、変えるなら両方） */
export const COVER = {
  kicker: "FIT STAGE HANDBOOK",
  headline: "「ジムに通う」から「ジムを持つ」へ。",
  tagline: "未来へ続く、健やかさ。",
  mission: "「動ける環境」を持てない人をゼロにしていく。",
};

/** 表紙の言葉の英語（英語の画面で出す。日本語を変えたらここも） */
export const COVER_EN = {
  kicker: "FIT STAGE HANDBOOK",
  headline: "From \"going to a gym\" to \"having your own gym\".",
  tagline: "Health that carries into the future.",
  mission: "Until no one is left without a place to move.",
};

/** 章（フォルダ）の名前。英語の画面では英語の名前 */
export function folderTitle(folder: string, lang: "ja" | "en"): string {
  return lang === "en" ? chapterOf(folder).titleEn ?? folder : folder;
}

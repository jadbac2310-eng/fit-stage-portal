import { redirect } from "next/navigation";

/** 前の「応募者・新規のお客さま」のURL。2026-12-17 に2つの画面に分けたので、古いリンクはそちらへ送る */
export default async function PipelineRedirect({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; hidden?: string }>;
}) {
  const { tab, hidden } = await searchParams;
  const q = hidden === "1" ? "?hidden=1" : "";
  redirect(tab === "lead" ? `/leads${q}` : `/recruits${q}`);
}

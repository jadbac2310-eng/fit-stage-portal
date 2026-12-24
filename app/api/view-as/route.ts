import { NextRequest, NextResponse } from "next/server";
import { getRealMember, getMember } from "@/lib/members";
import { VIEW_AS_COOKIE, VIEW_AS_MAX_AGE } from "@/lib/view-as";

export const dynamic = "force-dynamic";

function safePath(to: string | null): string {
  if (!to || !to.startsWith("/") || to.startsWith("//")) return "/dashboard";
  return to;
}

/**
 * 「トレーナーの見え方で見る」を始める・やめる（lib/view-as.ts）。
 * ?id=<担当者のid> で始める（代表だけ）。?off=1 でやめる（だれでも。クッキーを消すだけ）。&to= で開く画面。
 */
export async function GET(req: NextRequest) {
  const to = safePath(req.nextUrl.searchParams.get("to"));
  const res = NextResponse.redirect(new URL(to, req.nextUrl.origin));
  const off = req.nextUrl.searchParams.get("off");
  const id = (req.nextUrl.searchParams.get("id") ?? "").trim();
  if (off || !id) {
    res.cookies.delete(VIEW_AS_COOKIE);
    return res;
  }
  const real = await getRealMember();
  if (!real?.isOwner) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (id === real.id) { res.cookies.delete(VIEW_AS_COOKIE); return res; }
  const target = await getMember(id);
  if (!target) return NextResponse.json({ error: "not found" }, { status: 404 });
  res.cookies.set(VIEW_AS_COOKIE, target.id, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: VIEW_AS_MAX_AGE });
  return res;
}

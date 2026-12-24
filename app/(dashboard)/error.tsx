"use client";

import { ErrorRecover } from "@/components/layout/error-recover";

/** ポータルの中の画面が読み込めなかったとき（左の目次は残したまま）。中身は components/layout/error-recover.tsx */
export default function DashboardError() {
  return <ErrorRecover />;
}

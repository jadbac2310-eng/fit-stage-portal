"use client";

import { ErrorRecover } from "@/components/layout/error-recover";

/** いちばん外側の「読み込めなかった」画面（英語の既定の画面の代わり）。中身は components/layout/error-recover.tsx */
export default function GlobalError() {
  return (
    <html lang="ja">
      <body>
        <ErrorRecover />
      </body>
    </html>
  );
}

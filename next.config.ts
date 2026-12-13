import type { NextConfig } from "next";

/**
 * いま動いているポータルの版（コミットの番号）。画面に焼き込み、サーバーの版と比べて
 * 「古い画面のまま保存して英語のエラーが出る」のを防ぐ（components/layout/deploy-guard.tsx）。
 */
const BUILD_ID = process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || "dev";

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_ID: BUILD_ID },
  // @react-pdf/renderer は fontkit 等を含むためバンドルせず実行時に require する。
  // imapflow・mailparser（メールの受信箱 /mail-inbox）も、Node の net/tls・文字コードの表を使うので同じ扱いにする
  serverExternalPackages: ["@react-pdf/renderer", "imapflow", "mailparser"],
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
    // 一度開いた画面を30秒は端末に置いておき、行ったり来たりしたときにすぐ出す（2026-12-01 尚樹「スピード感を」）。
    // 保存（サーバーアクションの revalidatePath・router.refresh）をしたら、その場で読み直されるので古いままにはならない。
    // ほかの人が入れた変更は、最大30秒おくれて見えることがある（読み込み直せばすぐ出る）。
    staleTimes: {
      dynamic: 30,
    },
  },
};

export default nextConfig;

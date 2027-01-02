"use client";

import { useSyncExternalStore } from "react";

/** iPhone・iPad か。iPad は Mac と名乗るので、タッチできるかも見る */
export function isIosDevice(ua: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
}

/**
 * iPhone・iPad では、PDF の「保存」（ダウンロード）を出さず、共有の1つだけにするために使う（2027-01-02 尚樹「PDFと一緒にポータルのurlもとぶ」）。
 * iPhone で保存すると PDF がブラウザの画面で開き、そこから共有すると、ページの URL も一緒に送られることがあるため。
 * 共有の画面には「"ファイル"に保存」もあるので、保存もそこからできる。
 */
export function useIsIos(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => isIosDevice(navigator.userAgent, navigator.maxTouchPoints),
    () => false,
  );
}

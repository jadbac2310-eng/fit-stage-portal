"use client";

import { createContext, useContext, type ReactNode } from "react";

/** この画面を見ている人が領収書を作れるか（lib/receipt-access.ts の判断をページから渡す） */
const ReceiptAccessContext = createContext(false);

export function ReceiptAccessProvider({ allowed, children }: { allowed: boolean; children: ReactNode }) {
  return <ReceiptAccessContext.Provider value={allowed}>{children}</ReceiptAccessContext.Provider>;
}

export function useCanIssueReceipt(): boolean {
  return useContext(ReceiptAccessContext);
}

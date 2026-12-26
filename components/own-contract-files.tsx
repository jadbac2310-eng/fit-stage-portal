"use client";

import { useState } from "react";
import type { ContractFile } from "@/lib/member-contract-files-types";
import { openContractFileAction } from "@/app/(dashboard)/master/contracts/actions";

/** 本人の画面に出す、自分の契約書の PDF（代表が「本人にも見せる」にしたものだけ。2026-12-26） */
export function OwnContractFiles({ files, en }: { files: ContractFile[]; en: boolean }) {
  const [error, setError] = useState("");
  if (files.length === 0) return null;
  const open = async (id: string) => {
    setError("");
    const w = window.open("", "_blank");
    const r = await openContractFileAction(id);
    if (!r.ok) { w?.close(); setError(r.error); return; }
    if (w) w.location.href = r.url; else window.location.assign(r.url);
  };
  return (
    <div className="mt-2 space-y-1">
      {files.map((f) => (
        <button key={f.id} type="button" onClick={() => open(f.id)}
          className="block w-full text-left rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-900 hover:bg-gray-100 [overflow-wrap:anywhere]">
          {en ? "Open" : "開く"}：{f.fileName}
          <span className="ml-2 text-xs text-gray-500">{f.kind === "signed" ? (en ? "Signed" : "署名ずみ") : (en ? "Before signing" : "署名前")}</span>
        </button>
      ))}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

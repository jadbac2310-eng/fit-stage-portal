"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Copy, Mail, MessageCircle, MessageSquare, Phone, X } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { useLang, useT } from "@/components/i18n/lang-provider";
import { useSubmitLock } from "@/lib/use-submit-lock";
import type { OrgPerson } from "@/lib/org-chart";
import { dialNumber, isLineId, lineHref, type OrgContact } from "@/lib/org-contact-types";
import { saveOrgContactAction } from "./actions";

/**
 * 組織図で人を押したときの連絡先（2027-01-02 野口さん「これタッチして連絡先とか LINE 分かるように」）。
 * 出るのは、管理者と受付の担当（サム・野口）だけ。スマホは下から、パソコンは真ん中に出る。
 */
export function ContactSheet({ person, contact, face, onClose }: { person: OrgPerson; contact?: OrgContact; face: ReactNode; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const { locked: saving, run } = useSubmitLock();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = before; };
  }, [onClose]);

  const copy = async (v: string) => {
    try { await navigator.clipboard.writeText(v); setCopied(v); setTimeout(() => setCopied(""), 1500); } catch { /* 写せない端末では、文字を長押しで写してもらう */ }
  };
  const name = lang === "en" ? person.en : person.ja;
  const line = lineHref(contact?.line);
  const tel = dialNumber(contact?.phone);
  const input = "w-full px-3 py-2.5 border border-gray-300 text-base bg-white focus:outline-none focus:ring-2 focus:ring-blue-500";
  const main = "flex items-center justify-center gap-2 py-3 text-sm font-bold transition";

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center" role="dialog" aria-modal="true" aria-label={t(`${name} の連絡先`, `${name} – contact`)}>
      <div className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div className="relative w-full md:max-w-md bg-white max-h-[90dvh] overflow-y-auto border-t-4 border-gold-500 shadow-2xl pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <button type="button" onClick={onClose} aria-label={t("閉じる", "Close")} className="absolute right-2 top-2 p-2.5 text-gray-500 hover:text-gray-800"><X size={20} /></button>
        <div className="flex items-center gap-4 px-5 pt-5 pb-4">
          {face}
          <div className="min-w-0 pr-8">
            <p className="text-lg font-bold text-gray-900 leading-tight">{name}</p>
            {(person.note || person.noteEn) && <p className="text-xs text-gray-500 mt-1">{lang === "en" ? person.noteEn : person.note}</p>}
          </div>
        </div>

        {!contact ? (
          <p className="px-5 text-sm text-gray-600 leading-relaxed">{t("この人は、まだポータルの「トレーナー・スタッフ」に登録されていません。登録すると、ここに連絡先を入れられます。", "This person is not on the Trainers & staff page yet. Add them there to store contact details.")}</p>
        ) : editing ? (
          <form className="px-5 space-y-3" action={(fd) => run(async () => {
            setError("");
            const r = await saveOrgContactAction(person.id, fd);
            if (!r.ok) { setError(r.error ?? t("保存できませんでした", "Could not save.")); return; }
            setEditing(false);
            router.refresh();
          })}>
            <label className="block text-xs font-semibold text-gray-600">{t("LINE（ID か、友だち追加のリンク）", "LINE (ID or add-friend link)")}
              <input name="line" defaultValue={contact.line ?? ""} maxLength={200} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="https://line.me/ti/p/…" className={`${input} mt-1 font-normal`} />
            </label>
            <label className="block text-xs font-semibold text-gray-600">{t("電話番号", "Phone")}
              <input name="phone" type="tel" defaultValue={contact.phone ?? ""} maxLength={30} placeholder="090-0000-0000" className={`${input} mt-1 font-normal`} />
            </label>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <div className="flex gap-2">
              <button type="submit" disabled={saving} className="flex items-center gap-1.5 bg-navy-900 text-white text-sm font-bold px-6 py-2.5 disabled:opacity-50">{saving ? <><Spinner size={12} /> {t("保存中...", "Saving...")}</> : t("保存する", "Save")}</button>
              <button type="button" onClick={() => { setEditing(false); setError(""); }} className="text-sm text-gray-500 px-3">{t("やめる", "Cancel")}</button>
            </div>
          </form>
        ) : (
          <div className="px-5 space-y-2.5">
            {line && contact.line ? (
              <div>
                <a href={line} target="_blank" rel="noopener noreferrer" className={`${main} bg-[#06C755] text-white hover:brightness-95`}><MessageCircle size={18} />{t("LINE を開く", "Open LINE")}</a>
                {isLineId(contact.line) && (
                  <Value v={contact.line} label="ID" copied={copied === contact.line} onCopy={copy} />
                )}
              </div>
            ) : <Missing label="LINE" />}
            {tel && contact.phone ? (
              <div>
                <div className="grid grid-cols-2 gap-2">
                  <a href={`tel:${tel}`} className={`${main} bg-navy-900 text-white`}><Phone size={16} />{t("電話", "Call")}</a>
                  <a href={`sms:${tel}`} className={`${main} border border-navy-900 text-navy-900`}><MessageSquare size={16} />SMS</a>
                </div>
                <Value v={contact.phone} copied={copied === contact.phone} onCopy={copy} />
              </div>
            ) : <Missing label={t("電話", "Phone")} />}
            {contact.email ? (
              <div>
                <a href={`mailto:${contact.email}`} className={`${main} border border-navy-900 text-navy-900`}><Mail size={16} />{t("メール", "Email")}</a>
                <Value v={contact.email} copied={copied === contact.email} onCopy={copy} />
              </div>
            ) : <Missing label={t("メール", "Email")} />}
            {(contact.areas || contact.hours || contact.note) && (
              <dl className="border-t border-[var(--portal-line)] pt-3 text-[13px] leading-relaxed space-y-1">
                {([[t("エリア", "Areas"), contact.areas], [t("時間帯", "Hours"), contact.hours], [t("メモ", "Note"), contact.note]] as const).map(([k, v]) => v && (
                  <div key={k} className="flex gap-3"><dt className="w-14 flex-shrink-0 text-gray-500">{k}</dt><dd className="min-w-0 text-gray-900 [overflow-wrap:anywhere]">{v}</dd></div>
                ))}
              </dl>
            )}
            <button type="button" onClick={() => setEditing(true)} className="text-sm text-blue-600 underline underline-offset-2 py-1">{t("LINE・電話を入れる／直す", "Add or edit LINE & phone")}</button>
          </div>
        )}
      </div>
    </div>
  );
}

function Value({ v, label, copied, onCopy }: { v: string; label?: string; copied: boolean; onCopy: (v: string) => void }) {
  const t = useT();
  return (
    <div className="flex items-center justify-between gap-2 pt-1">
      <p className="min-w-0 text-sm text-gray-800 select-all [overflow-wrap:anywhere]">{label && <span className="text-gray-500 mr-1.5">{label}</span>}{v}</p>
      <button type="button" onClick={() => onCopy(v)} className="flex-shrink-0 flex items-center gap-1 text-xs text-blue-600 px-2 py-1.5"><Copy size={12} />{copied ? t("コピーしました", "Copied") : t("コピー", "Copy")}</button>
    </div>
  );
}

function Missing({ label }: { label: string }) {
  const t = useT();
  return <p className="border border-dashed border-gray-300 px-3 py-2.5 text-sm text-gray-500 text-center">{t(`${label}：まだ入っていません`, `${label}: not added yet`)}</p>;
}

"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

/**
 * 時刻を5分きざみで選ぶ欄（2026-12-07 尚樹「サイボウズみたいに時間を5分刻みに」）。
 *
 * iPhone の時刻の入力（type="time"・"datetime-local"）は step を無視して1分きざみの輪になるので、
 * 「時」と「分」の2つの選択にした。分は 00・05・…・55。
 * 前に1分単位で入れた時刻（10:07 など）を開いたときは、その分も選択肢に足して消さない。
 *
 * TimeSelect      … "HH:MM"（スケジュールの個人予定・業務のように、日付と時刻を別に持つ欄）
 * DateTimeSelect  … "YYYY-MM-DDTHH:MM"（レッスン・体験のように datetime-local だった欄）
 */

const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0"));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));

const BASE = "px-2 py-2 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500";

export function TimeSelect({
  value, onChange, name, required, disabled, className, ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  /** フォームにそのまま送るときの名前（隠しの入力に入る） */
  name?: string;
  required?: boolean;
  disabled?: boolean;
  /** 選択の見た目（枠・余白）。幅はこちらで決める */
  className?: string;
  ariaLabel?: string;
}) {
  const h = /^\d{2}:\d{2}/.test(value) ? value.slice(0, 2) : "";
  const m = h ? value.slice(3, 5) : "";
  const minutes = m && !MINUTES.includes(m) ? [...MINUTES, m].sort() : MINUTES;
  const sel = cn(BASE, className, "w-auto flex-none pr-1");

  return (
    <span className="inline-flex items-center gap-1" aria-label={ariaLabel}>
      <select
        value={h}
        required={required}
        disabled={disabled}
        aria-label={ariaLabel ? `${ariaLabel}（時）` : "時"}
        onChange={(e) => {
          const nh = e.target.value;
          onChange(nh ? `${nh}:${m || "00"}` : "");
        }}
        className={sel}
      >
        <option value="">--</option>
        {HOURS.map((x) => <option key={x} value={x}>{Number(x)}</option>)}
      </select>
      <span className="text-gray-500 text-sm">:</span>
      <select
        value={m}
        disabled={disabled || !h}
        aria-label={ariaLabel ? `${ariaLabel}（分）` : "分"}
        onChange={(e) => onChange(`${h}:${e.target.value}`)}
        className={sel}
      >
        {!h && <option value="">--</option>}
        {minutes.map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
      {name && <input type="hidden" name={name} value={h ? `${h}:${m || "00"}` : ""} />}
    </span>
  );
}

export function DateTimeSelect({
  value, defaultValue, onChange, name, required, disabled, className, id,
}: {
  /** "YYYY-MM-DDTHH:MM"。渡さなければ defaultValue から中で持つ（name でフォームに送る） */
  value?: string;
  defaultValue?: string;
  onChange?: (v: string) => void;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  /** 日付の欄の見た目（w-full などはそのままでよい） */
  className?: string;
  id?: string;
}) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;

  // 日付だけ・時刻だけ入れた途中の状態は、外へは "" を渡しつつ、ここで覚えておく
  const [d, setD] = useState(current.slice(0, 10));
  const [t, setT] = useState(current.slice(11, 16));
  const [prev, setPrev] = useState(current);
  if (current !== prev) {
    // 外から値が変わった（開始を変えたら終了も動く、など）
    setPrev(current);
    setD(current.slice(0, 10));
    setT(current.slice(11, 16));
  }

  const emit = (nd: string, nt: string) => {
    setD(nd);
    setT(nt);
    const v = nd && nt ? `${nd}T${nt}` : "";
    setPrev(v);
    if (value === undefined) setInner(v);
    onChange?.(v);
  };

  return (
    <div className="flex items-center gap-1.5 min-w-0">
      <input
        id={id}
        type="date"
        value={d}
        required={required}
        disabled={disabled}
        onChange={(e) => emit(e.target.value, e.target.value && !t ? "10:00" : t)}
        className={cn(className, "flex-1 min-w-0 w-auto")}
      />
      <TimeSelect value={t} onChange={(nt) => emit(d, nt)} required={required} disabled={disabled} className={className} />
      {name && <input type="hidden" name={name} value={d && t ? `${d}T${t}` : ""} />}
    </div>
  );
}

"use client";

import { initialPasswordProblem, passwordProblem } from "@/lib/password-rules";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { useSubmitLock } from "@/lib/use-submit-lock";
import {
  Plus, Pencil, Trash2, X, Mail, Briefcase, StickyNote,
  Camera, User, Lock, Eye, EyeOff, KeyRound, ShieldCheck, Receipt, Crown, BellRing, CalendarClock, Cake, Languages,
  MapPin, Clock, Home, IdCard, Search, ChevronDown, Copy, Check, Landmark,
} from "lucide-react";
import { Member } from "@/lib/members";
import { BANK_ACCOUNT_TYPES, type MemberPrivate } from "@/lib/member-private-types";
import { hasWorkInfo, WORK_INFO_MAX, type MemberQuickInfo } from "@/lib/member-work-info-types";
import { useT } from "@/components/i18n/lang-provider";
import { createMember, updateMemberAction, deleteMemberAction, resetMfaAction, saveWorkInfoAction } from "./actions";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/ui/avatar";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Spinner } from "@/components/ui/spinner";
import { shrinkImage, setInputFile } from "@/lib/image-resize";
import { PageTitle } from "@/components/ui/page-title";

// ─── アバター選択 ─────────────────────────────────────
function AvatarPicker({ currentSrc, name }: { currentSrc?: string; name?: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(currentSrc ?? null);
  const [working, setWorking] = useState(false);
  const initials = (name ?? "").split(/\s+/).map((s) => s[0]).filter(Boolean).slice(0, 2).join("");

  return (
    <div className="flex flex-col items-center gap-2 mb-2">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="relative w-20 h-20 rounded-full overflow-hidden group cursor-pointer"
        aria-label="写真を選択"
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="アバター" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-blue-100 flex items-center justify-center">
            {initials
              ? <span className="text-2xl font-bold text-blue-700">{initials}</span>
              : <User size={32} className="text-blue-300" />}
          </div>
        )}
        <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
          <Camera size={20} className="text-white" />
          <span className="text-white text-xs mt-1">変更</span>
        </div>
      </button>
      <span className="text-xs text-gray-400">タップして写真を選択</span>
      <input
        ref={inputRef}
        type="file"
        name="avatar"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={async (e) => {
          const input = e.currentTarget;
          const f = input.files?.[0];
          if (!f) return;
          setPreview(URL.createObjectURL(f));
          // iPhoneの写真はそのままだと大きすぎてサーバーに弾かれる。
          // アイコンに元の解像度はいらないので、送る前にここで縮める。
          setWorking(true);
          try {
            const small = await shrinkImage(f, { maxSize: 512, quality: 0.85, targetBytes: 300 * 1024 });
            if (small !== f) {
              setInputFile(input, small);   // 入れ替えに失敗したら元のまま送る
              setPreview(URL.createObjectURL(small));
            }
          } finally {
            setWorking(false);
          }
        }}
      />
      {working && <span className="text-xs text-gray-400">写真を準備しています...</span>}
    </div>
  );
}

// ─── パスワード入力フィールド ──────────────────────────
function PasswordInput({ name, placeholder }: { name: string; placeholder: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        type={show ? "text" : "password"}
        name={name}
        placeholder={placeholder}
        autoComplete="new-password"
        className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <button
        type="button"
        onClick={() => setShow(!show)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
        tabIndex={-1}
      >
        {show ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
    </div>
  );
}

// ─── パスワードセクション ─────────────────────────────
function PasswordSection({ isEdit, hasPassword, forOther }: { isEdit: boolean; hasPassword: boolean; forOther: boolean }) {
  const [expanded, setExpanded] = useState(!isEdit);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const mismatch = password !== "" && confirm !== "" && password !== confirm;

  if (isEdit && !expanded) {
    return (
      <div>
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-gray-600 flex items-center gap-1.5">
            <Lock size={12} /> パスワード
          </span>
          <div className="flex items-center gap-3">
            {hasPassword
              ? <span className="text-xs text-green-600 font-medium flex items-center gap-1"><KeyRound size={11} />設定済み</span>
              : <span className="text-xs text-gray-400">未設定</span>
            }
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="text-xs text-blue-600 hover:underline font-medium"
            >
              {hasPassword ? "変更する" : "設定する"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-xs font-semibold text-gray-600 flex items-center gap-1.5">
          <Lock size={12} /> {isEdit ? "新しいパスワード" : "パスワード"}
          {!isEdit && <span className="text-red-500 ml-0.5">*</span>}
        </label>
        {isEdit && (
          <button
            type="button"
            onClick={() => { setExpanded(false); setPassword(""); setConfirm(""); }}
            className="text-xs text-gray-400 hover:text-gray-600"
          >
            キャンセル
          </button>
        )}
      </div>
      <div>
        <PasswordInput name="password" placeholder={isEdit ? "新しいパスワード" : "パスワード"} />
        {/* 値追跡用の隠れinputは使わず、直接formDataから取得 */}
      </div>
      <div>
        <PasswordInput name="passwordConfirm" placeholder="パスワードを再入力" />
      </div>
      <p className="text-xs text-gray-500 leading-relaxed">
        {forOther
          ? "最初のパスワードです（123456 などでもかまいません）。本人が次にポータルを開くと、自分のパスワードを決める画面が出ます。"
          : "8文字以上。英字と数字をまぜてください。"}
      </p>
      {mismatch && (
        <p className="text-xs text-red-500 flex items-center gap-1">
          パスワードが一致しません
        </p>
      )}
    </div>
  );
}

// ─── 2段階認証のやり直し（管理者だけ。2026-12-18〜） ─────────
function ResetMfaButton({ memberId, name }: { memberId: string; name: string }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs text-gray-500">2段階認証（認証アプリを失くした・機種を替えたとき）</span>
      <button type="button" disabled={busy}
        className="text-xs text-blue-600 hover:underline font-medium disabled:opacity-50"
        onClick={async () => {
          if (!window.confirm(`${name} さんの2段階認証をやり直しますか？ 次のログインで、認証アプリの設定からやり直します。`)) return;
          setBusy(true);
          const r = await resetMfaAction(memberId);
          setBusy(false);
          setMsg(r.ok ? "やり直しにしました" : (r.error ?? "できませんでした"));
        }}>
        {msg || "やり直す"}
      </button>
    </div>
  );
}

// ─── 話せる言語 ───────────────────────────────────────
const LANGUAGE_CHOICES = ["日本語", "English"];

/** 話せる言語：日本語・English はチェック、それ以外（中国語など）は「その他」に書く */
function LanguagesField({ value }: { value?: string }) {
  const list = (value ?? "").split("・").map((v) => v.trim()).filter(Boolean);
  const other = list.filter((v) => !LANGUAGE_CHOICES.includes(v)).join("・");
  return (
    <div>
      <input type="hidden" name="languagesField" value="1" />
      <label className="text-xs font-semibold text-gray-600 mb-1.5 flex items-center gap-1.5">
        <Languages size={12} /> 話せる言語 <span className="text-gray-300 font-normal">（任意）</span>
      </label>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {LANGUAGE_CHOICES.map((l) => (
          <label key={l} className="flex items-center gap-1.5 text-sm text-gray-700 cursor-pointer">
            <input type="checkbox" name="language" value={l} defaultChecked={list.includes(l)} className="w-4 h-4 accent-blue-600" />
            {l}
          </label>
        ))}
        <input
          name="languageOther"
          defaultValue={other}
          placeholder="その他（例：中国語）"
          className="flex-1 min-w-[10rem] px-3 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
      <p className="text-xs text-gray-400 mt-1">担当者一覧に出ます。英語のお客さまの担当を決めるときの目安に</p>
    </div>
  );
}

// ─── 研修中の歩合 ─────────────────────────────────────
function fmtMd(ymd?: string): string {
  return ymd ? `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}` : "";
}

/** 研修中のトレーナー：オンの間は 1回○円。オフにすると今日のレッスンから通常の歩合（研修中の回は研修の額のまま） */
function TrainingField({ defaultValues }: { defaultValues?: Partial<Member> }) {
  const ongoing = defaultValues?.trainingPay != null && !!defaultValues?.trainingFrom && !defaultValues?.trainingUntil;
  const [on, setOn] = useState(ongoing);
  return (
    <div className="bg-gold-50 rounded-xl p-3 border border-[var(--portal-line)]">
      <input type="hidden" name="trainingField" value="1" />
      <label className="flex items-center justify-between cursor-pointer">
        <span className="text-xs font-semibold text-gray-600 flex items-center gap-1.5">
          <CalendarClock size={12} /> 研修中（歩合を1回○円の固定にする）
        </span>
        <input
          type="checkbox"
          name="trainingOn"
          checked={on}
          onChange={(e) => setOn(e.target.checked)}
          className="w-5 h-5 accent-blue-600"
        />
      </label>
      {on && (
        <div className="flex items-center gap-2 text-sm text-gray-600 mt-2">
          <span>1回</span>
          <input
            name="trainingPay"
            type="number"
            min="0"
            step="100"
            inputMode="numeric"
            required
            defaultValue={defaultValues?.trainingPay ?? 3000}
            className="w-28 px-3 py-2 rounded-xl border border-gray-300 bg-white text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <span>円</span>
        </div>
      )}
      <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
        {on
          ? ongoing
            ? `${fmtMd(defaultValues?.trainingFrom)}から研修中。レッスン（体験も）は歩合率ではなくこの額を払います。研修が終わったら、ここをオフにして保存してください。`
            : "保存した日のレッスンから、歩合率ではなくこの額を払います（体験も）。"
          : ongoing
            ? "保存すると、今日のレッスンから通常の歩合（50%など）に戻ります。研修中にやったレッスンは研修の額のままです。"
            : defaultValues?.trainingUntil
              ? `前の研修：${fmtMd(defaultValues.trainingFrom)}〜${fmtMd(defaultValues.trainingUntil)}・1回${(defaultValues.trainingPay ?? 0).toLocaleString()}円。いまは通常の歩合です。`
              : "研修中のトレーナーだけオンにします。オフにすると通常の歩合（50%など）に戻ります。"}
      </p>
    </div>
  );
}

// ─── 新しい条件の歩合（2026-12-17〜・これから入る人だけ） ─────────
/** 入れた人は 対面（店舗・出張・体験）がこの率、オンラインが 70%。空なら今までどおり 50%・80% */
function NewRateField({ defaultValues }: { defaultValues?: Partial<Member> }) {
  return (
    <div className="bg-gold-50 rounded-xl p-3 border border-[var(--portal-line)]">
      <input type="hidden" name="newRateField" value="1" />
      <label className="text-xs font-semibold text-gray-600 block mb-1.5">新しい条件の歩合（12月までのレッスンに使う）</label>
      <div className="flex items-center gap-2 text-sm text-gray-600">
        <span>対面</span>
        <input
          name="newRate"
          type="number"
          min="1"
          max="100"
          step="1"
          inputMode="numeric"
          defaultValue={defaultValues?.newTermsRate ?? ""}
          placeholder="例 45"
          className="w-24 px-3 py-2 rounded-xl border border-gray-300 bg-white text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <span>%・オンライン 70%</span>
      </div>
      <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
        2027年1月1日のレッスンからは、ここが空でも全員 対面45%・オンライン70% です。ここは12月までに新しい条件で入った人のための欄で、
        入れるとその人の過去の月の歩合も変わります（今いる人には入れない）。研修中の額やお客さまごとの決まりがあれば、そちらが先です。
      </p>
    </div>
  );
}

// ─── チームと通知の受け持ち（2026-12-18〜・管理者だけが変えられる） ─────────
/** グローバルチーム（スケジュールの絞り込みに使う）と、HP から届く知らせを足して受け取るか */
function TeamNotifyField({ defaultValues }: { defaultValues?: Partial<Member> }) {
  return (
    <div className="bg-gray-50 rounded-xl p-3 border border-[var(--portal-line)] space-y-2">
      <input type="hidden" name="teamNotifyField" value="1" />
      <p className="text-xs font-semibold text-gray-600">チーム・通知の受け持ち</p>
      <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
        <input type="checkbox" name="teamEnglish" defaultChecked={defaultValues?.team === "english"} className="w-4 h-4 accent-blue-600" />
        グローバルチーム
      </label>
      <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
        <input type="checkbox" name="notifyRecruit" defaultChecked={defaultValues?.notifyRecruit === true} className="w-4 h-4 accent-blue-600" />
        トレーナー応募の LINE の通知を受け取る
      </label>
      <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
        <input type="checkbox" name="notifyCustomer" defaultChecked={defaultValues?.notifyCustomer === true} className="w-4 h-4 accent-blue-600" />
        日本語のお客さまの LINE の通知を受け取る（お問い合わせ・体験予約・入会・同意）
      </label>
      <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
        <input type="checkbox" name="notifyCustomerEn" defaultChecked={defaultValues?.notifyCustomerEn === true} className="w-4 h-4 accent-blue-600" />
        英語のお客さまの LINE の通知を受け取る（英語の入会フォーム・英語の同意）
      </label>
      <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
        <input type="checkbox" name="lineEnglish" defaultChecked={defaultValues?.lineEnglish === true} className="w-4 h-4 accent-blue-600" />
        ポータルから届く LINE を英語でも受け取る（英語の下に日本語を並べる）
      </label>
      <p className="text-xs text-gray-500 leading-relaxed">
        グローバルチームの人は、スケジュールの担当者の絞り込みで「グローバルチーム」を選ぶと、全員の予定がまとめて出ます。
        通知は、管理者に届くものに足して届きます（本人が LINE を連携していないと届きません）。
      </p>
    </div>
  );
}

// ─── フォーム ─────────────────────────────────────────
function MemberForm({
  defaultValues,
  privateValues,
  isEdit = false,
  isSelf = false,
  isAdmin = false,
  onClose,
  action,
  submitLabel,
}: {
  defaultValues?: Partial<Member>;
  /** 住所・電話番号（管理者と本人だけに渡る） */
  privateValues?: MemberPrivate;
  isEdit?: boolean;
  /** 自分の編集か（自分のパスワードは強い決まり、ほかの人には最初のパスワード） */
  isSelf?: boolean;
  isAdmin?: boolean;
  onClose: () => void;
  action: (fd: FormData) => Promise<{ error?: string } | void>;
  submitLabel: string;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const { locked: loading, run } = useSubmitLock();
  const [name, setName] = useState(defaultValues?.name ?? "");
  const [error, setError] = useState("");

  async function handleSubmit(fd: FormData) {
    const pw = (fd.get("password") as string)?.trim();
    const pc = (fd.get("passwordConfirm") as string)?.trim();
    if (!isEdit && !pw) {
      setError("パスワードは必須です");
      return;
    }
    if (pw && pw !== pc) {
      setError("パスワードが一致しません");
      return;
    }
    const problem = !pw ? null : isSelf ? passwordProblem(pw, defaultValues?.email) : initialPasswordProblem(pw);
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    await run(async () => {
      const result = await action(fd);
      if (result?.error) {
        setError(result.error);
        return;
      }
      router.refresh();
      onClose();
    });
  }

  return (
    <form ref={formRef} action={handleSubmit} encType="multipart/form-data" className="space-y-4">
      <AvatarPicker currentSrc={defaultValues?.avatarUrl} name={name} />

      <div>
        <label className="text-xs font-semibold text-gray-600 mb-1.5 flex items-center gap-1.5">
          <User size={12} /> 名前 <span className="text-red-500">*</span>
        </label>
        <input
          name="name"
          required
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="山田 太郎"
          className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div>
        <label className="text-xs font-semibold text-gray-600 mb-1.5 flex items-center gap-1.5">
          <Briefcase size={12} /> 役割 <span className="text-red-500">*</span>
        </label>
        <input
          name="role"
          required
          defaultValue={defaultValues?.role}
          placeholder="トレーナー、マネージャー など"
          className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div>
        <label className="text-xs font-semibold text-gray-600 mb-1.5 flex items-center gap-1.5">
          <Mail size={12} /> メールアドレス <span className="text-red-500">*</span>
        </label>
        <input
          name="email"
          type="email"
          required
          defaultValue={defaultValues?.email}
          placeholder="example@fitstage.jp"
          className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div>
        <label className="text-xs font-semibold text-gray-600 mb-1.5 flex items-center gap-1.5">
          <Cake size={12} /> 生年月日 <span className="text-gray-300 font-normal">（任意）</span>
        </label>
        <input
          name="birthDate"
          type="date"
          defaultValue={defaultValues?.birthDate ?? ""}
          className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <p className="text-xs text-gray-400 mt-1">「今日の一手」（運気）を出すのに使います。本人もそのページから入れられます</p>
      </div>

      {isEdit && <LanguagesField value={defaultValues?.languages} />}

      <div>
        <label className="text-xs font-semibold text-gray-600 mb-1.5 flex items-center gap-1.5">
          <Receipt size={12} /> インボイス登録番号 <span className="text-gray-300 font-normal">（任意）</span>
        </label>
        <input
          name="invoiceNumber"
          defaultValue={defaultValues?.invoiceNumber ?? ""}
          placeholder="T1234567890123"
          className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <p className="text-xs text-gray-400 mt-1">コミッション明細に表示されます</p>
      </div>

      {/* 住所・電話番号（2026-12-20〜）。members とは別の表に入り、管理者と本人だけが見られる */}
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 space-y-3">
        <input type="hidden" name="privateField" value="1" />
        <p className="text-xs font-semibold text-gray-600 flex items-center gap-1.5">
          <Lock size={12} /> 連絡先・口座（管理者と本人だけが見られます）
        </p>
        <div>
          <label className="text-xs text-gray-600 mb-1 block">郵便番号</label>
          <input
            name="postalCode"
            inputMode="numeric"
            autoComplete="postal-code"
            defaultValue={privateValues?.postalCode ?? ""}
            placeholder="123-4567"
            className="w-full max-w-[10rem] px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="text-xs text-gray-600 mb-1 block">住所</label>
          <input
            name="address"
            autoComplete="street-address"
            defaultValue={privateValues?.address ?? ""}
            placeholder="大阪府吹田市〇〇町1-2-3 〇〇マンション101"
            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="text-xs text-gray-600 mb-1 block">電話番号</label>
          <input
            name="phone"
            type="tel"
            autoComplete="tel"
            defaultValue={privateValues?.phone ?? ""}
            placeholder="090-1234-5678"
            className="w-full max-w-[14rem] px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <p className="text-xs font-semibold text-gray-600 pt-1">振込先の口座</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-gray-600 mb-1 block">銀行名</label>
            <input name="bankName" defaultValue={privateValues?.bankName ?? ""} placeholder="〇〇銀行" className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="text-xs text-gray-600 mb-1 block">支店名</label>
            <input name="bankBranch" defaultValue={privateValues?.bankBranch ?? ""} placeholder="〇〇支店" className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="text-xs text-gray-600 mb-1 block">口座の種類</label>
            <select name="bankAccountType" defaultValue={privateValues?.bankAccountType ?? ""} className="w-full max-w-[10rem] px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">選んでください</option>
              {BANK_ACCOUNT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-600 mb-1 block">口座番号</label>
            <input name="bankAccountNumber" inputMode="numeric" defaultValue={privateValues?.bankAccountNumber ?? ""} placeholder="1234567" className="w-full max-w-[12rem] px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
        </div>
        <div>
          <label className="text-xs text-gray-600 mb-1 block">口座名義（カタカナ）</label>
          <input name="bankAccountHolder" defaultValue={privateValues?.bankAccountHolder ?? ""} placeholder="ヤマダ タロウ" className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </div>
      </div>

      {/* 支払日は人によって違う（杉元さんは15日、ほかは25日）。
          画面に決め打ちで書くと、違う人の振込日を間違えるのでここで持たせる。
          支払日を決めるのは管理者だけ（2026-12-23 尚樹）。本人には決まっている日を見せるだけ。 */}
      {!isAdmin ? (
        <p className="text-xs text-gray-500">コミッションの支払日：月末じめ 翌月{defaultValues?.commissionPayDay ?? 25}日払い（変えたいときは代表へ）</p>
      ) : (
      <div>
        <label className="text-xs font-semibold text-gray-600 mb-1.5 flex items-center gap-1.5">
          <CalendarClock size={12} /> コミッションの支払日
        </label>
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500">月末じめ 翌月</span>
          <input
            name="commissionPayDay"
            type="number"
            min="1"
            max="31"
            inputMode="numeric"
            defaultValue={defaultValues?.commissionPayDay ?? 25}
            className="w-20 px-3 py-2.5 rounded-xl border border-gray-300 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <span className="text-sm text-gray-500">日払い</span>
        </div>
        <p className="text-xs text-gray-400 mt-1">コミッション明細に振込日として出ます（既定は25日）</p>
      </div>
      )}

      {/* 研修中の歩合（2026-11-23）。管理者が「研修中」をオン／オフする。支払いの条件なので管理者だけ。 */}
      {isAdmin && isEdit && <TrainingField defaultValues={defaultValues} />}
      {isAdmin && isEdit && <NewRateField defaultValues={defaultValues} />}
      {isAdmin && isEdit && <TeamNotifyField defaultValues={defaultValues} />}

      <div>
        <label className="text-xs font-semibold text-gray-600 mb-1.5 flex items-center gap-1.5">
          <StickyNote size={12} /> メモ
        </label>
        <textarea
          name="note"
          defaultValue={defaultValues?.note}
          rows={2}
          placeholder="備考など（任意）"
          className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
        />
      </div>

      {isAdmin && (
        <div className="bg-gray-50 rounded-xl p-3 border border-gray-200">
          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-xs font-semibold text-gray-600 flex items-center gap-1.5">
              <ShieldCheck size={12} /> 管理者権限
            </span>
            <input
              type="checkbox"
              name="isAdmin"
              defaultChecked={defaultValues?.isAdmin ?? false}
              className="w-4 h-4 accent-blue-600"
            />
          </label>
          <p className="text-xs text-gray-400 mt-1.5">オンにすると管理者として扱われます</p>
        </div>
      )}

      {isAdmin && (
        <div className="bg-gray-50 rounded-xl p-3 border border-gray-200">
          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-xs font-semibold text-gray-600 flex items-center gap-1.5">
              <Crown size={12} /> オーナー（歩合の対象外）
            </span>
            <input
              type="checkbox"
              name="isOwner"
              defaultChecked={defaultValues?.isOwner ?? false}
              className="w-4 h-4 accent-amber-600"
            />
          </label>
          <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
            運営者本人に付けます。トレーナー歩合・営業歩合・成約ボーナスのいずれも支払わず、
            その売上はまるごと利益に残ります（利益＝オーナーの取り分）。
          </p>
        </div>
      )}

      <div className="bg-gray-50 rounded-xl p-3 border border-gray-200 space-y-3">
        <div>
          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-xs font-semibold text-gray-600 flex items-center gap-1.5">
              <BellRing size={12} /> LINEの通知を送る
            </span>
            <input
              type="checkbox"
              name="lineNotify"
              defaultChecked={defaultValues?.lineNotify ?? true}
              className="w-4 h-4 accent-blue-600"
            />
          </label>
          <p className="text-xs text-gray-400 mt-1.5">
            この人へのLINE通知をまとめてオン／オフします。オフにすると、レッスンの登録・予定の変更・
            開始前のリマインド・体験の申込、どれも届かなくなります（ポータルの権限はそのままです）。
          </p>
        </div>

        <div className="pt-3 border-t border-gray-200">
          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-xs font-semibold text-gray-600 flex items-center gap-1.5">
              <BellRing size={12} /> 予定のリマインドを受け取る
            </span>
            <input
              type="checkbox"
              name="lessonReminder"
              defaultChecked={defaultValues?.lessonReminder ?? true}
              className="w-4 h-4 accent-blue-600"
            />
          </label>
          <p className="text-xs text-gray-400 mt-1.5">
            自分の予定（通知をオンにした個人予定）の開始前に、LINEでお知らせします。オフにするとこの人には届きません。
            レッスン・体験の開始前のお知らせは送っていません。
          </p>
        </div>
      </div>

      {/* パスワード */}
      <div className="bg-gray-50 rounded-xl p-3 border border-gray-200">
        <PasswordSection isEdit={isEdit} hasPassword={!!defaultValues?.authUserId} forOther={!isSelf} />
        {isAdmin && isEdit && defaultValues?.id && defaultValues?.authUserId && <ResetMfaButton memberId={defaultValues.id} name={defaultValues.name ?? ""} />}
      </div>

      {error && <p className="text-xs text-red-500">{error}</p>}

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition"
        >
          キャンセル
        </button>
        <button
          type="submit"
          disabled={loading}
          className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold transition flex items-center justify-center gap-2"
        >
          {loading && <Spinner size={14} />}
          {loading ? "保存中..." : submitLabel}
        </button>
      </div>
    </form>
  );
}

// ─── 担当者カード ─────────────────────────────────────
function MemberCard({ member, isAdmin, currentMemberId, privateValues, quick, showQuick, canEditQuick }: { member: Member; isAdmin: boolean; currentMemberId?: string; privateValues?: MemberPrivate; quick?: MemberQuickInfo; showQuick?: boolean; canEditQuick?: boolean }) {
  const router = useRouter();
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [detail, setDetail] = useState(false);
  // 詳細（口座・住所など）を開けるのは、管理者と本人だけ（ほかの人には中身が渡っていない）
  const canSeeDetail = isAdmin || member.id === currentMemberId;
  const { locked: deleting, run: runDelete } = useSubmitLock();
  const boundUpdate = updateMemberAction.bind(null, member.id);

  function handleDelete() {
    if (deleting) return;
    if (!confirm(`「${member.name}」を削除しますか？`)) return;
    runDelete(async () => {
      await deleteMemberAction(member.id);
      router.refresh();
    });
  }

  if (editing) {
    return (
      <div className="bg-white rounded-2xl border-2 border-blue-400 p-4 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm font-bold text-gray-900">担当者を編集</p>
          <button onClick={() => setEditing(false)} className="text-gray-400 hover:text-gray-600">
            <X size={16} />
          </button>
        </div>
        <MemberForm
          defaultValues={member}
          privateValues={privateValues}
          isEdit
          isSelf={member.id === currentMemberId}
          isAdmin={isAdmin}
          onClose={() => setEditing(false)}
          action={boundUpdate}
          submitLabel="保存する"
        />
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden hover:shadow-sm transition-shadow">
      <div className="flex items-center gap-3 px-4 pt-4 pb-3">
        <Avatar name={member.name} src={member.avatarUrl} size="xl" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-gray-900 leading-snug">{member.name}</p>
          {member.role && <p className="text-xs text-blue-600 font-medium mt-0.5">{member.role}</p>}
          {member.email && (
            <p className="text-xs text-gray-400 mt-1 flex items-center gap-1 truncate">
              <Mail size={10} className="flex-shrink-0" />{member.email}
            </p>
          )}
          {member.languages && (
            <p className="text-xs text-gray-600 mt-1 flex items-center gap-1">
              <Languages size={11} className="flex-shrink-0 text-gray-400" />{member.languages}
            </p>
          )}
          {member.note && (
            <p className="text-xs text-gray-400 mt-1 leading-relaxed line-clamp-2">{member.note}</p>
          )}
        </div>
        <div className="flex-shrink-0 flex flex-col items-end gap-1">
          {member.isAdmin && (
            <span className="flex items-center gap-1 text-xs text-purple-600 bg-purple-50 px-2 py-1 rounded-full font-medium">
              <ShieldCheck size={11} /> 管理者
            </span>
          )}
          {member.isOwner && (
            <span className="flex items-center gap-1 text-xs text-amber-700 bg-amber-50 px-2 py-1 rounded-full font-medium">
              <Crown size={11} /> オーナー
            </span>
          )}
          {member.team === "english" && (
            <span className="text-xs text-blue-700 bg-blue-50 px-2 py-1 rounded-full font-medium whitespace-nowrap">グローバル</span>
          )}
          {isAdmin && member.notifyRecruit && (
            <span className="text-xs text-gray-600 bg-gray-100 px-2 py-1 rounded-full font-medium whitespace-nowrap">応募の通知</span>
          )}
          {isAdmin && member.notifyCustomer && (
            <span className="text-xs text-gray-600 bg-gray-100 px-2 py-1 rounded-full font-medium whitespace-nowrap">お客さまの通知</span>
          )}
          {isAdmin && member.notifyCustomerEn && (
            <span className="text-xs text-gray-600 bg-gray-100 px-2 py-1 rounded-full font-medium whitespace-nowrap">英語のお客さまの通知</span>
          )}
          {isAdmin && member.lineEnglish && (
            <span className="text-xs text-gray-600 bg-gray-100 px-2 py-1 rounded-full font-medium whitespace-nowrap">LINE は英語つき</span>
          )}
          {isAdmin && member.trainingPay != null && member.trainingFrom && !member.trainingUntil && (
            <span className="text-xs text-gold-600 bg-gold-50 px-2 py-1 rounded-full font-medium whitespace-nowrap">
              研修中・1回{member.trainingPay.toLocaleString()}円
            </span>
          )}
        </div>
      </div>

      {showQuick && <QuickInfoBox member={member} info={quick} canEdit={!!canEditQuick} />}
      {canSeeDetail && detail && <MemberDetailBox member={member} priv={privateValues} />}

      <div className="flex items-center gap-2 px-4 pb-3">
        {canSeeDetail && (
          <button
            type="button"
            onClick={() => setDetail((v) => !v)}
            aria-expanded={detail}
            className="flex items-center gap-1.5 text-xs text-white font-semibold bg-blue-600 hover:bg-blue-700 px-3 py-1.5 rounded-lg transition whitespace-nowrap"
          >
            <ChevronDown size={12} className={cn("transition-transform", detail && "rotate-180")} />
            {detail ? t("詳細を閉じる", "Hide details") : t("詳細", "Details")}
          </button>
        )}
        {(isAdmin || member.id === currentMemberId) && (
          <button
            onClick={() => setEditing(true)}
            className="flex items-center gap-1.5 text-xs text-gray-600 hover:text-blue-600 font-medium bg-gray-50 hover:bg-blue-50 border border-gray-200 hover:border-blue-300 px-3 py-1.5 rounded-lg transition whitespace-nowrap"
          >
            <Pencil size={11} /> 編集
          </button>
        )}
        {isAdmin && (
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="flex items-center gap-1.5 text-xs text-red-500 hover:text-red-600 disabled:text-red-400 font-medium bg-red-50 hover:bg-red-100 border border-red-300 px-3 py-1.5 rounded-lg transition ml-auto whitespace-nowrap"
          >
            {deleting ? <><Spinner size={11} /> 削除中...</> : <><Trash2 size={11} /> 削除</>}
          </button>
        )}
      </div>
    </div>
  );
}

// ─── 詳細（住所・電話・口座。2026-12-25 尚樹「振り込みにも使うから、詳細を押したら口座も見られるように」）───
// 渡ってくるのは、管理者には全員の分、ほかの人には自分の分だけ（page.tsx）。受付の担当にも、ほかの人の分は渡らない。
function CopyButton({ text, label }: { text: string; label: string }) {
  const t = useT();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch { /* コピーできない端末では何もしない（字は長押しで写せる） */ }
      }}
      className="flex-shrink-0 inline-flex items-center gap-1 text-[11px] text-blue-600 hover:text-blue-800 border border-gray-200 bg-white px-2 py-1 rounded-md"
      aria-label={label}
    >
      {done ? <><Check size={11} />{t("コピーしました", "Copied")}</> : <><Copy size={11} />{t("コピー", "Copy")}</>}
    </button>
  );
}

function MemberDetailBox({ member, priv }: { member: Member; priv?: MemberPrivate }) {
  const t = useT();
  const empty = <span className="text-gray-300">{t("未入力", "Not set")}</span>;
  const row = "flex items-start gap-2 text-xs leading-relaxed";
  const label = "flex-shrink-0 w-[5.5rem] text-gray-500";
  const val = "flex-1 min-w-0 text-gray-900 [overflow-wrap:anywhere] select-all";
  const hasBank = !!(priv?.bankName || priv?.bankBranch || priv?.bankAccountNumber || priv?.bankAccountHolder);
  // 振込の画面に貼りやすいよう、口座をひとまとめにした文
  const bankText = [
    [priv?.bankName, priv?.bankBranch].filter(Boolean).join(" "),
    [priv?.bankAccountType, priv?.bankAccountNumber].filter(Boolean).join(" "),
    priv?.bankAccountHolder,
  ].filter(Boolean).join("\n");
  const address = [priv?.postalCode ? `〒${priv.postalCode}` : "", priv?.address].filter(Boolean).join(" ");
  return (
    <div className="mx-4 mb-3 rounded-lg border border-[var(--portal-line)] bg-white px-3 py-2.5 space-y-3">
      <div className="space-y-1">
        <p className="text-xs font-bold text-gray-900 flex items-center gap-1.5"><Landmark size={12} />{t("振込先の口座", "Bank account")}</p>
        {hasBank ? (
          <>
            <div className={row}><span className={label}>{t("銀行・支店", "Bank / branch")}</span><span className={val}>{[priv?.bankName, priv?.bankBranch].filter(Boolean).join(" ") || empty}</span></div>
            <div className={row}><span className={label}>{t("種類", "Type")}</span><span className={val}>{priv?.bankAccountType || empty}</span></div>
            <div className={row}>
              <span className={label}>{t("口座番号", "Number")}</span>
              <span className={cn(val, "font-bold tracking-wider")}>{priv?.bankAccountNumber || empty}</span>
              {priv?.bankAccountNumber && <CopyButton text={priv.bankAccountNumber} label={t("口座番号をコピー", "Copy account number")} />}
            </div>
            <div className={row}>
              <span className={label}>{t("名義", "Holder")}</span>
              <span className={val}>{priv?.bankAccountHolder || empty}</span>
              {priv?.bankAccountHolder && <CopyButton text={priv.bankAccountHolder} label={t("名義をコピー", "Copy holder name")} />}
            </div>
            <div className="pt-0.5"><CopyButton text={bankText} label={t("口座をまとめてコピー", "Copy all bank details")} /> <span className="text-[11px] text-gray-400">{t("銀行・支店・種類・番号・名義をまとめて", "bank, branch, type, number and holder")}</span></div>
          </>
        ) : (
          <p className="text-xs text-gray-400">{t("口座はまだ入っていません（「編集」から入れられます）", "No bank account yet (add it from Edit).")}</p>
        )}
      </div>
      <div className="space-y-1 border-t border-gray-100 pt-2.5">
        <p className="text-xs font-bold text-gray-900 flex items-center gap-1.5"><Lock size={12} />{t("連絡先など", "Contact details")}</p>
        <div className={row}><span className={label}>{t("住所", "Address")}</span><span className={val}>{address || empty}</span></div>
        <div className={row}>
          <span className={label}>{t("電話番号", "Phone")}</span>
          <span className={val}>{priv?.phone ? <a href={`tel:${priv.phone.replace(/[^0-9+]/g, "")}`} className="text-blue-600 underline">{priv.phone}</a> : empty}</span>
        </div>
        <div className={row}><span className={label}>{t("メール", "Email")}</span><span className={val}>{member.email || empty}</span></div>
        <div className={row}><span className={label}>{t("生年月日", "Birth date")}</span><span className={val}>{member.birthDate ? member.birthDate.replace(/-/g, "/") : empty}</span></div>
        <div className={row}><span className={label}>{t("インボイス", "Invoice no.")}</span><span className={val}>{member.invoiceNumber || <span className="text-gray-400">{t("なし", "None")}</span>}</span></div>
      </div>
      <p className="text-[11px] text-gray-400">{t("この詳細は、管理者と本人だけに見えます。", "Only admins and the person themselves can see these details.")}</p>
    </div>
  );
}

// ─── エリア・時間帯の早見（2026-12-25）──────────────────
// 編集を開かなくても、だれに・どこの・何時のレッスンを頼めるかが一覧で分かるように。
// 渡ってくるのは 管理者・受付の担当（サム・野口）には全員の分、ほかの人には自分の分だけ。
function QuickInfoBox({ member, info, canEdit }: { member: Member; info?: MemberQuickInfo; canEdit: boolean }) {
  const t = useT();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const { locked: saving, run } = useSubmitLock();
  const empty = <span className="text-gray-300">{t("未入力", "Not set")}</span>;
  const input = "w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500";

  if (editing) {
    return (
      <form
        className="mx-4 mb-3 rounded-lg border border-blue-300 bg-blue-50/40 p-3 space-y-2.5"
        action={(fd) => run(async () => {
          setError("");
          const r = await saveWorkInfoAction(member.id, fd);
          if (!r.ok) { setError(r.error ?? t("保存できませんでした", "Could not save.")); return; }
          setEditing(false);
          router.refresh();
        })}
      >
        <div>
          <label className="text-xs font-semibold text-gray-600 mb-1 flex items-center gap-1.5"><MapPin size={12} />{t("対応エリア", "Areas")}</label>
          <input name="areas" defaultValue={info?.areas ?? ""} maxLength={WORK_INFO_MAX.areas} placeholder={t("例：大阪市・北摂・神戸（車あり）", "e.g. Osaka city, Hokusetsu, Kobe")} className={input} />
        </div>
        <div>
          <label className="text-xs font-semibold text-gray-600 mb-1 flex items-center gap-1.5"><Clock size={12} />{t("行ける時間帯", "Available hours")}</label>
          <input name="hours" defaultValue={info?.hours ?? ""} maxLength={WORK_INFO_MAX.hours} placeholder={t("例：平日 18時以降／土日 終日", "e.g. Weekdays after 6 pm / weekends all day")} className={input} />
        </div>
        <div>
          <label className="text-xs font-semibold text-gray-600 mb-1 flex items-center gap-1.5"><StickyNote size={12} />{t("メモ", "Note")} <span className="text-gray-300 font-normal">{t("（任意）", "(optional)")}</span></label>
          <input name="note" defaultValue={info?.note ?? ""} maxLength={WORK_INFO_MAX.note} placeholder={t("例：1月は帰国／女性のお客さまも可", "e.g. Away in January")} className={input} />
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex items-center gap-2">
          <button type="submit" disabled={saving} className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white text-xs font-semibold px-4 py-2 rounded-lg transition">
            {saving ? <><Spinner size={11} /> {t("保存中...", "Saving...")}</> : t("保存する", "Save")}
          </button>
          <button type="button" onClick={() => { setEditing(false); setError(""); }} className="text-xs text-gray-500 hover:text-gray-700 px-2 py-2">{t("やめる", "Cancel")}</button>
        </div>
      </form>
    );
  }

  const row = "flex items-start gap-2 text-xs leading-relaxed";
  const label = "flex-shrink-0 w-[5.5rem] text-gray-500 flex items-center gap-1";
  return (
    <div className="mx-4 mb-3 rounded-lg border border-[var(--portal-line)] bg-gray-50 px-3 py-2.5 space-y-1">
      <div className={row}>
        <span className={label}><MapPin size={11} />{t("エリア", "Areas")}</span>
        <span className="flex-1 min-w-0 font-medium text-gray-900 [overflow-wrap:anywhere]">{info?.areas || empty}</span>
      </div>
      <div className={row}>
        <span className={label}><Clock size={11} />{t("時間帯", "Hours")}</span>
        <span className="flex-1 min-w-0 font-medium text-gray-900 [overflow-wrap:anywhere]">{info?.hours || empty}</span>
      </div>
      {info?.livesIn && (
        <div className={row}>
          <span className={label}><Home size={11} />{t("住まい", "Lives in")}</span>
          <span className="flex-1 min-w-0 text-gray-700 [overflow-wrap:anywhere]">{info.livesIn}</span>
        </div>
      )}
      {info?.visa && (
        <div className={row}>
          <span className={label}><IdCard size={11} />{t("在留資格", "Visa")}</span>
          <span className="flex-1 min-w-0 text-gray-700 [overflow-wrap:anywhere]">{info.visa}</span>
        </div>
      )}
      {info?.note && (
        <div className={row}>
          <span className={label}><StickyNote size={11} />{t("メモ", "Note")}</span>
          <span className="flex-1 min-w-0 text-gray-700 [overflow-wrap:anywhere]">{info.note}</span>
        </div>
      )}
      {canEdit && (
        <button type="button" onClick={() => setEditing(true)} className="text-xs text-blue-600 hover:underline font-medium pt-0.5">
          {hasWorkInfo(info) ? t("エリア・時間帯を直す", "Edit areas & hours") : t("＋ エリア・時間帯を入れる", "+ Add areas & hours")}
        </button>
      )}
    </div>
  );
}

// ─── メインコンポーネント ─────────────────────────────
export function MembersClient({ members, isAdmin, currentMemberId, privateInfo = {}, quickInfo = {}, canSeeQuick = false }: {
  members: Member[]; isAdmin: boolean; currentMemberId?: string; privateInfo?: Record<string, MemberPrivate>;
  /** エリア・時間帯・住まい（市区町村まで）。管理者と受付の担当には全員の分、ほかの人には自分の分だけ */
  quickInfo?: Record<string, MemberQuickInfo>;
  /** 全員の分を見られる人（管理者・受付の担当）。さがす欄を出し、全員の分をその場で直せる */
  canSeeQuick?: boolean;
}) {
  const t = useT();
  const [showAdd, setShowAdd] = useState(false);
  const [q, setQ] = useState("");
  // 名前・役割・言語・エリア・時間帯・住まい・メモから、スペース区切りの言葉を全部ふくむ人だけ
  const words = q.trim().toLowerCase().split(/[\s　]+/).filter(Boolean);
  const shown = !canSeeQuick || words.length === 0 ? members : members.filter((m) => {
    const k = quickInfo[m.id];
    const hay = [m.name, m.role, m.languages, m.note, k?.areas, k?.hours, k?.livesIn, k?.note].filter(Boolean).join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });

  return (
    <div className="p-4 md:p-6 max-w-2xl mx-auto">
      <PageTitle
        title="担当者マスタ"
        sub={
          <>
            {members.length}名登録済み
          </>
        }
        right={
          isAdmin && (
            <button
              onClick={() => setShowAdd(true)}
              className="hidden md:flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2.5 rounded-xl text-sm transition"
            >
              <Plus size={16} /> 担当者を追加
            </button>
          )
        }
      />

      {showAdd && (
        <div className="hidden md:block bg-white rounded-2xl border-2 border-blue-400 p-5 mb-4 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm font-bold text-gray-900">新しい担当者</p>
            <button onClick={() => setShowAdd(false)} className="text-gray-400 hover:text-gray-600">
              <X size={16} />
            </button>
          </div>
          <MemberForm isAdmin={isAdmin} onClose={() => setShowAdd(false)} action={createMember} submitLabel="追加する" />
        </div>
      )}

      {members.length === 0 && !showAdd ? (
        <div className="text-center py-16">
          <p className="text-4xl mb-3">👤</p>
          <p className="text-sm font-semibold text-gray-600">担当者が登録されていません</p>
          {isAdmin && (
            <>
              <p className="text-xs text-gray-400 mt-1">最初の担当者を追加しましょう</p>
              <button
                onClick={() => setShowAdd(true)}
                className="mt-5 inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition"
              >
                <Plus size={15} /> 担当者を追加
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          {canSeeQuick && (
            <div className="mb-3">
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  autoComplete="off" placeholder={t("エリア・時間帯・名前でさがす", "Search area, hours, name")}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <p className="text-xs text-gray-500 mt-1.5">
                {t(
                  "エリア・時間帯・住まい（市区町村まで）は、管理者と受付の担当（サム・あいみ）だけに全員の分が見えます。ほかの人には自分の分だけ。",
                  "Areas, hours and where each person lives (city only) are shown for everyone only to admins and the reception leads (Sam, Aimi). Others see only their own.",
                )}
              </p>
            </div>
          )}
          <div className="space-y-2">
            {shown.map((m) => (
              <MemberCard
                key={m.id} member={m} isAdmin={isAdmin} currentMemberId={currentMemberId} privateValues={privateInfo[m.id]}
                quick={quickInfo[m.id]}
                showQuick={canSeeQuick || m.id === currentMemberId}
                canEditQuick={canSeeQuick || m.id === currentMemberId}
              />
            ))}
            {shown.length === 0 && (
              <p className="text-sm text-gray-500 text-center py-8">{t("当てはまる人がいません", "No one matches.")}</p>
            )}
          </div>
        </>
      )}

      {isAdmin && (
        <button
          onClick={() => setShowAdd(true)}
          className="md:hidden fixed bottom-6 right-4 w-14 h-14 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-full shadow-lg shadow-blue-200 flex items-center justify-center transition z-30"
          aria-label="担当者を追加"
        >
          <Plus size={26} />
        </button>
      )}

      {showAdd && (
        <BottomSheet title="新しい担当者" onClose={() => setShowAdd(false)} scrollable>
          <MemberForm isAdmin={isAdmin} onClose={() => setShowAdd(false)} action={createMember} submitLabel="追加する" />
        </BottomSheet>
      )}
    </div>
  );
}

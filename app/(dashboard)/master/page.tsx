import Link from "next/link";
import { Users, Image, Tag, ArrowRight, CreditCard, Building2, Store, Landmark, Receipt, Dumbbell, Repeat, Coins, Hammer } from "lucide-react";
import { getMembers, getCurrentIsAdmin } from "@/lib/members";
import { getMaterialsCount } from "@/lib/materials";
import { getKeywordsCount } from "@/lib/keywords";
import { getAllPlans } from "@/lib/plans-master";
import { getRentalGymsCount } from "@/lib/rental-gyms";
import { getStoresCount } from "@/lib/stores";
import { getFctStoresCount } from "@/lib/fct-stores";
import { getAvenirStoresCount } from "@/lib/avenir-stores";
import { PageTitle } from "@/components/ui/page-title";
import { getT } from "@/lib/i18n-server";

export const dynamic = "force-dynamic";

/**
 * マスタ管理は、設定にあたるもの（担当者・素材・回数券の種類・店舗・レンタルジムなど）だけを並べる。
 * 「顧客」「入会申し込み」「同意の記録」は左のメニュー「お客さま」から入る
 * （2026-12-05 尚樹「ポータルの整理、ぜんぶ」。同じ画面への入口が2か所あって迷うため、ここからは外した）。
 * 毎月の請求項目・顧客ごとの会場料金・経費は管理者だけに出す（2026-12-23 尚樹「トレーナーに見えてもしゃあない」）。
 */
export default async function MasterPage() {
  const t = await getT();
  const [members, materialsCount, keywordsCount, plans, rentalGymsCount, storesCount, fctStoresCount, avenirStoresCount, isAdmin] = await Promise.all([
    getMembers(),
    getMaterialsCount(),
    getKeywordsCount(),
    getAllPlans(),
    getRentalGymsCount(),
    getStoresCount(),
    getFctStoresCount(),
    getAvenirStoresCount(),
    getCurrentIsAdmin(),
  ]);

  return (
    <div className="p-4 md:p-6 max-w-2xl mx-auto">
      <PageTitle
        title={t("マスタ管理", "Master data")}
        sub={t("店舗・回数券の種類・担当者などの設定", "Settings: studios, session pass types, staff and more")}
      />
      <p className="text-xs text-gray-500 mb-3">{t("顧客・入会申し込み・同意の記録は、左のメニューの「お客さま」にあります。", "Clients, applications and consent records are under \"Customers\" in the left menu.")}</p>

      <div className="space-y-2">
        <Link
          href="/master/members"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Users size={20} className="text-blue-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">{t("担当者マスタ", "Staff")}</p>
            <p className="text-xs text-gray-500 mt-0.5">{t("スタッフ・担当者の管理", "Manage staff")}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{t(`${members.length}名`, `${members.length}`)}</span>
            <ArrowRight size={16} className="text-gray-400 group-hover:text-blue-500 transition" />
          </div>
        </Link>

        <Link
          href="/master/materials"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Image size={20} className="text-purple-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">{t("素材マスタ", "Materials")}</p>
            <p className="text-xs text-gray-500 mt-0.5">{t("ロゴ・画像素材の管理", "Logos and images")}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{t(`${materialsCount}件`, `${materialsCount}`)}</span>
            <ArrowRight size={16} className="text-gray-400 group-hover:text-purple-500 transition" />
          </div>
        </Link>
        <Link
          href="/master/plans"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <CreditCard size={20} className="text-indigo-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">{t("プランマスタ", "Plans")}</p>
            <p className="text-xs text-gray-500 mt-0.5">{t("各コースの標準金額の管理", "Standard price for each course")}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{t(`${plans.length}件`, `${plans.length}`)}</span>
            <ArrowRight size={16} className="text-gray-400 group-hover:text-indigo-500 transition" />
          </div>
        </Link>

        <Link
          href="/master/rental-gyms"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-rose-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Building2 size={20} className="text-rose-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">{t("レンタルジムマスタ", "Rental gyms")}</p>
            <p className="text-xs text-gray-500 mt-0.5">{t("レンタルジムの名前・住所・料金", "Rental gym names, addresses and fees")}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{t(`${rentalGymsCount}件`, `${rentalGymsCount}`)}</span>
            <ArrowRight size={16} className="text-gray-400 group-hover:text-rose-500 transition" />
          </div>
        </Link>

        <Link
          href="/master/stores"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-teal-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Store size={20} className="text-teal-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">{t("店舗マスタ", "Studios")}</p>
            <p className="text-xs text-gray-500 mt-0.5">{t("店舗の名前・住所", "Studio names and addresses")}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{t(`${storesCount}件`, `${storesCount}`)}</span>
            <ArrowRight size={16} className="text-gray-400 group-hover:text-teal-500 transition" />
          </div>
        </Link>

        <Link
          href="/master/fct-stores"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-sky-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Landmark size={20} className="text-sky-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">{t("FCT店舗マスタ", "FCT venues")}</p>
            <p className="text-xs text-gray-500 mt-0.5">{t("FCT店舗の名前・住所・利用料", "FCT venue names, addresses and fees")}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{t(`${fctStoresCount}件`, `${fctStoresCount}`)}</span>
            <ArrowRight size={16} className="text-gray-400 group-hover:text-sky-500 transition" />
          </div>
        </Link>

        <Link
          href="/master/avenir-stores"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-rose-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Dumbbell size={20} className="text-rose-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">{t("アヴニール店舗マスタ", "Avenir venues")}</p>
            <p className="text-xs text-gray-500 mt-0.5">{t("アヴニール店舗の名前・住所・利用料", "Avenir venue names, addresses and fees")}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{t(`${avenirStoresCount}件`, `${avenirStoresCount}`)}</span>
            <ArrowRight size={16} className="text-gray-400 group-hover:text-rose-500 transition" />
          </div>
        </Link>

        {isAdmin && (
        <Link
          href="/master/monthly-items"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-violet-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Repeat size={20} className="text-violet-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">{t("毎月の請求項目", "Monthly billing items")}</p>
            <p className="text-xs text-gray-500 mt-0.5">{t("レッスン料とは別に毎月つける項目", "Items billed every month on top of lesson fees")}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <ArrowRight size={16} className="text-gray-400 group-hover:text-violet-500 transition" />
          </div>
        </Link>
        )}

        {isAdmin && (
        <Link
          href="/master/venue-fees"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Coins size={20} className="text-emerald-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">{t("顧客ごとの会場料金", "Venue fees per client")}</p>
            <p className="text-xs text-gray-500 mt-0.5">{t("同じ会場でも顧客によって料金が違うとき", "When the same venue costs differently per client")}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <ArrowRight size={16} className="text-gray-400 group-hover:text-emerald-500 transition" />
          </div>
        </Link>
        )}

        {isAdmin && (
        <Link
          href="/master/expenses"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Receipt size={20} className="text-slate-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">{t("経費マスタ", "Expenses")}</p>
            <p className="text-xs text-gray-500 mt-0.5">{t("家賃・広告費など、利益から差し引く支出", "Rent, ads and other costs taken from profit")}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <ArrowRight size={16} className="text-gray-400 group-hover:text-slate-500 transition" />
          </div>
        </Link>
        )}

        <Link
          href="/side-jobs"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Hammer size={20} className="text-amber-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">{t("単発の仕事", "One-off jobs")}</p>
            <p className="text-xs text-gray-500 mt-0.5">{t("マシン設置など。売上と外注費を経営サマリーに入れる", "Machine installs etc. Adds sales and outsourcing costs to the business summary")}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <ArrowRight size={16} className="text-gray-400 group-hover:text-amber-500 transition" />
          </div>
        </Link>

        <Link
          href="/master/keywords"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-green-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Tag size={20} className="text-green-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">{t("キーワードマスタ", "Keywords")}</p>
            <p className="text-xs text-gray-500 mt-0.5">{t("SEOキーワードの一覧・管理", "SEO keyword list")}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{t(`${keywordsCount.toLocaleString()}件`, keywordsCount.toLocaleString())}</span>
            <ArrowRight size={16} className="text-gray-400 group-hover:text-green-500 transition" />
          </div>
        </Link>
      </div>
    </div>
  );
}

import Link from "next/link";
import { Users, Image, Tag, ArrowRight, UserCheck, CreditCard, Building2, Store, Landmark, Receipt, Dumbbell, Repeat, Coins, FileSignature, Hammer, ClipboardCheck } from "lucide-react";
import { getMembers } from "@/lib/members";
import { getMaterialsCount } from "@/lib/materials";
import { getKeywordsCount } from "@/lib/keywords";
import { getCustomersCount } from "@/lib/customers";
import { getAllPlans } from "@/lib/plans-master";
import { getRentalGymsCount } from "@/lib/rental-gyms";
import { getStoresCount } from "@/lib/stores";
import { getFctStoresCount } from "@/lib/fct-stores";
import { getAvenirStoresCount } from "@/lib/avenir-stores";
import { getNewMembershipApplicationsCount } from "@/lib/membership-applications";
import { PageTitle } from "@/components/ui/page-title";

export const dynamic = "force-dynamic";

export default async function MasterPage() {
  const [members, materialsCount, keywordsCount, customersCount, plans, rentalGymsCount, storesCount, fctStoresCount, avenirStoresCount, newApplicationsCount] = await Promise.all([
    getMembers(),
    getMaterialsCount(),
    getKeywordsCount(),
    getCustomersCount(),
    getAllPlans(),
    getRentalGymsCount(),
    getStoresCount(),
    getFctStoresCount(),
    getAvenirStoresCount(),
    getNewMembershipApplicationsCount(),
  ]);

  return (
    <div className="p-4 md:p-6 max-w-2xl mx-auto">
      <PageTitle
        title="マスタ管理"
        sub="各種マスタデータの管理"
      />

      <div className="space-y-2">
        <Link
          href="/master/members"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Users size={20} className="text-blue-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">担当者マスタ</p>
            <p className="text-xs text-gray-500 mt-0.5">スタッフ・担当者の管理</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{members.length}名</span>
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
            <p className="font-semibold text-gray-900 text-sm">素材マスタ</p>
            <p className="text-xs text-gray-500 mt-0.5">ロゴ・画像素材の管理</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{materialsCount}件</span>
            <ArrowRight size={16} className="text-gray-400 group-hover:text-purple-500 transition" />
          </div>
        </Link>
        <Link
          href="/master/applications"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <FileSignature size={20} className="text-amber-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">入会申し込み</p>
            <p className="text-xs text-gray-500 mt-0.5">HPのフォームから届いた申込書</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {newApplicationsCount > 0 && (
              <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-700">
                未対応 {newApplicationsCount}
              </span>
            )}
            <ArrowRight size={16} className="text-gray-400 group-hover:text-amber-500 transition" />
          </div>
        </Link>

        <Link
          href="/master/consents"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <ClipboardCheck size={20} className="text-emerald-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">同意の記録</p>
            <p className="text-xs text-gray-500 mt-0.5">HPのフォームで確認事項に同意した記録</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <ArrowRight size={16} className="text-gray-400 group-hover:text-emerald-500 transition" />
          </div>
        </Link>

        <Link
          href="/master/customers"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <UserCheck size={20} className="text-orange-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">顧客マスタ</p>
            <p className="text-xs text-gray-500 mt-0.5">会員・顧客情報の管理</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{customersCount}名</span>
            <ArrowRight size={16} className="text-gray-400 group-hover:text-orange-500 transition" />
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
            <p className="font-semibold text-gray-900 text-sm">プランマスタ</p>
            <p className="text-xs text-gray-500 mt-0.5">各コースの標準金額の管理</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{plans.length}件</span>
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
            <p className="font-semibold text-gray-900 text-sm">レンタルジムマスタ</p>
            <p className="text-xs text-gray-500 mt-0.5">レンタルジムの名前・住所・料金</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{rentalGymsCount}件</span>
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
            <p className="font-semibold text-gray-900 text-sm">店舗マスタ</p>
            <p className="text-xs text-gray-500 mt-0.5">店舗の名前・住所</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{storesCount}件</span>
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
            <p className="font-semibold text-gray-900 text-sm">FCT店舗マスタ</p>
            <p className="text-xs text-gray-500 mt-0.5">FCT店舗の名前・住所・利用料</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{fctStoresCount}件</span>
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
            <p className="font-semibold text-gray-900 text-sm">アヴニール店舗マスタ</p>
            <p className="text-xs text-gray-500 mt-0.5">アヴニール店舗の名前・住所・利用料</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{avenirStoresCount}件</span>
            <ArrowRight size={16} className="text-gray-400 group-hover:text-rose-500 transition" />
          </div>
        </Link>

        <Link
          href="/master/monthly-items"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-violet-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Repeat size={20} className="text-violet-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">毎月の請求項目</p>
            <p className="text-xs text-gray-500 mt-0.5">レッスン料とは別に毎月つける項目</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <ArrowRight size={16} className="text-gray-400 group-hover:text-violet-500 transition" />
          </div>
        </Link>

        <Link
          href="/master/venue-fees"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Coins size={20} className="text-emerald-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">顧客ごとの会場料金</p>
            <p className="text-xs text-gray-500 mt-0.5">同じ会場でも顧客によって料金が違うとき</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <ArrowRight size={16} className="text-gray-400 group-hover:text-emerald-500 transition" />
          </div>
        </Link>

        <Link
          href="/master/expenses"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Receipt size={20} className="text-slate-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">経費マスタ</p>
            <p className="text-xs text-gray-500 mt-0.5">家賃・広告費など、利益から差し引く支出</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <ArrowRight size={16} className="text-gray-400 group-hover:text-slate-500 transition" />
          </div>
        </Link>

        <Link
          href="/side-jobs"
          className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm transition group"
        >
          <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Hammer size={20} className="text-amber-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm">単発の仕事</p>
            <p className="text-xs text-gray-500 mt-0.5">マシン設置など。売上と外注費を経営サマリーに入れる</p>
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
            <p className="font-semibold text-gray-900 text-sm">キーワードマスタ</p>
            <p className="text-xs text-gray-500 mt-0.5">SEOキーワードの一覧・管理</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400">{keywordsCount.toLocaleString()}件</span>
            <ArrowRight size={16} className="text-gray-400 group-hover:text-green-500 transition" />
          </div>
        </Link>
      </div>
    </div>
  );
}

import { getRentalGyms } from "./rental-gyms";
import { getStores } from "./stores";
import { getFctStores } from "./fct-stores";
import { getAvenirStores } from "./avenir-stores";
import { getCustomerVenueFees } from "./customer-venue-fees";
import { resolveVenueFee } from "./customer-venue-fees-types";
import { getCustomer } from "./customers";
import { isFctCustomer } from "./customers-types";
import type { VenueKind } from "./lessons-types";

/** レッスン・体験の場所と場所代（フォームから読んだもの・保存済みのもの） */
export interface VenueFeeFields {
  rentalGymId?: string | null;
  rentalGymFee?: number | null;
  storeId?: string | null;
  storeFee?: number | null;
  fctStoreId?: string | null;
  fctStoreFee?: number | null;
  avenirStoreId?: string | null;
  avenirStoreFee?: number | null;
}

const KINDS: { kind: VenueKind; id: "rentalGymId" | "storeId" | "fctStoreId" | "avenirStoreId"; fee: "rentalGymFee" | "storeFee" | "fctStoreFee" | "avenirStoreFee" }[] = [
  { kind: "gym", id: "rentalGymId", fee: "rentalGymFee" },
  { kind: "store", id: "storeId", fee: "storeFee" },
  { kind: "fct", id: "fctStoreId", fee: "fctStoreFee" },
  { kind: "avenir", id: "avenirStoreId", fee: "avenirStoreFee" },
];

/**
 * 管理者でない人の保存では、送られてきた場所代を使わず、こちらで決める（2026-12-23 尚樹「トレーナーに見えてもしゃあない」）。
 * 場所代はトレーナーの画面に出さないので、フォームからは届かない。届いても使わない（2027年1月からは報酬の計算のもとに入るため）。
 * - 前と同じ場所のままなら、前の額を残す（管理者が手で直した額を消さない）
 * - 場所を新しく選んだら、マスタの額（お客さまごとの場所代があればそちら。FCT経由のお客さまのFCT店舗は0円）
 */
export async function staffVenueFees<T extends VenueFeeFields>(
  customerId: string | undefined,
  posted: T,
  existing?: VenueFeeFields | null,
): Promise<T> {
  const [gyms, stores, fcts, avenirs, overrides, customer] = await Promise.all([
    getRentalGyms(), getStores(), getFctStores(), getAvenirStores(), getCustomerVenueFees(),
    customerId ? getCustomer(customerId) : Promise.resolve(null),
  ]);
  const masters: Partial<Record<VenueKind, { id: string; fee?: number | null }[]>> = {
    gym: gyms, store: stores, fct: fcts, avenir: avenirs,
  };
  const out: T = { ...posted };
  for (const k of KINDS) {
    const id = posted[k.id] ?? null;
    if (!id) { (out as VenueFeeFields)[k.fee] = null; continue; }
    if (existing && (existing[k.id] ?? null) === id) { (out as VenueFeeFields)[k.fee] = existing[k.fee] ?? null; continue; }
    const master = masters[k.kind]?.find((v) => v.id === id);
    (out as VenueFeeFields)[k.fee] = resolveVenueFee(customerId, k.kind, id, master?.fee ?? 0, overrides, { fctCustomer: isFctCustomer(customer) });
  }
  return out;
}

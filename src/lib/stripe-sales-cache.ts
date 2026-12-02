import type { Sale } from "./stripe-sales";

export const SALES_CACHE_SECONDS = 300;
export type SalesSnapshot = {
  connection_version: string;
  from_ts: number;
  to_ts: number;
  updated_at: string;
  payload: { sales: Sale[]; truncated: boolean; checkoutRead: boolean };
};

export function reusableSalesSnapshot(snapshot: SalesSnapshot, version: string, from: number, to: number, now: number) {
  const age = now - Date.parse(snapshot.updated_at) / 1000;
  if (snapshot.connection_version !== version || age < 0 || age >= SALES_CACHE_SECONDS || snapshot.payload.truncated) return false;
  return snapshot.from_ts <= from && (snapshot.to_ts >= to || (to >= now - SALES_CACHE_SECONDS && snapshot.to_ts >= now - SALES_CACHE_SECONDS));
}

export function sliceSalesSnapshot(snapshot: SalesSnapshot, from: number, to: number) {
  return { ...snapshot.payload, sales: snapshot.payload.sales.filter((s) => s.created >= from && s.created <= to) };
}
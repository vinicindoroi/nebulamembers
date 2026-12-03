import { toMajor } from "../../lib/stripe-sales.ts";

export function money(minor: number, currency: string | null) {
  if (!currency) return "—";
  return moneyMajor(toMajor(minor, currency), currency);
}

/** Meta spend already arrives in major units; never divide it into cents again. */
export function moneyMajor(amount: number, currency: string | null) {
  if (!currency) return "—";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: currency.toUpperCase(), maximumFractionDigits: 2 }).format(amount);
}

let regionNames: Intl.DisplayNames | null = null;
export function countryName(code: string) {
  try {
    regionNames ??= new Intl.DisplayNames(["pt-BR"], { type: "region" });
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

export function flag(code: string) {
  return code.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));
}

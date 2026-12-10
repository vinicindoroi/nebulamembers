import { COUNTRY_DOTS, GLOBE_MAP_SAMPLES } from "./country-dots.ts";

const PHI = (1 + Math.sqrt(5)) / 2;

/** [lat, lng] of dot `i` on COBE's spherical Fibonacci land lattice (marker convention). */
export function latticePoint(i: number, n = GLOBE_MAP_SAMPLES): [number, number] {
  const z = 1 - (2 * i + 1) / n;
  const phi = 2 * Math.PI * ((i * PHI) % 1);
  const lat = (Math.asin(z) * 180) / Math.PI;
  const lng = (((-phi * 180) / Math.PI + 540) % 360) - 180;
  return [lat, lng];
}

/** Decodes the delta/base-36 index list produced by scripts/gen-country-dots.mjs. */
export function decodeDots(encoded: string): number[] {
  let acc = 0;
  return encoded ? encoded.split(".").map((t) => (acc += parseInt(t, 36))) : [];
}

const cache = new Map<string, [number, number][]>();

/** Land dots inside a country (ISO alpha-2), or [] when the country is too small for the lattice. */
export function countryDots(code: string): [number, number][] {
  const key = code.toUpperCase();
  let dots = cache.get(key);
  if (!dots) {
    const enc = COUNTRY_DOTS[key];
    dots = enc ? decodeDots(enc).map((i) => latticePoint(i)) : [];
    cache.set(key, dots);
  }
  return dots;
}

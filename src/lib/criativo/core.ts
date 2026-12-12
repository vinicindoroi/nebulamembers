/**
 * Pure core for the Criativo (Media Uniqueizer) feature.
 * No DOM / browser / FFmpeg runtime dependencies so tests/criativo.mjs runs directly in Node.
 */

export type UniqueizerMode = "basic" | "normal" | "aggressive";
export type PixelColor = "white" | "red" | "green" | "blue" | "multi";
export type GeometricShiftLevel = "off" | "subtle" | "medium";
export type AntiOcrGridLevel = "off" | "subtle" | "strong";

export interface ImageUniqueizeOptions {
  mode: UniqueizerMode;
  /** 0–20, default 6 (~76% subpixels altered in normal mode) */
  noise: number;
  pixels: boolean;
  pixelCount: number;
  pixelSize: number;
  pixelColor: PixelColor;
  /** Optional cover blend opacity in percentage (5–10), used when a cover image is supplied */
  coverOpacityPct: number;
  /** Optional numeric seed for deterministic runs; omitted = fresh random seed */
  seed?: number;
  /** Anti-PDQ / pHash geometric micro-rotation + scale jitter + offset */
  geometricShift?: GeometricShiftLevel;
  /** Soft asymmetric low-frequency gradient to shift DCT/PDQ blocks */
  antiDctGradient?: boolean;
  /** Fine sub-pixel mesh to disrupt automated OCR character segmentation */
  antiOcrGrid?: AntiOcrGridLevel;
  /** Subtle randomized contrast / brightness / saturation jitter */
  colorJitter?: boolean;
  /** Strips JPEG APP1/APP2(ICC)/COM and PNG text/EXIF/C2PA binary chunks */
  deepBinaryStrip?: boolean;
  /** Optional horizontal mirror (best only when art has no text) */
  flipHorizontal?: boolean;
}

export interface VideoUniqueizeOptions {
  mode: UniqueizerMode;
  hasCover: boolean;
  sequence: boolean;
  hasSecondVideo: boolean;
  /** Black screen seconds between video 1 and video 2 (1–3600, default 10) */
  blackDuration: number;
  pixels: boolean;
  pixelCount: number;
  pixelSize: number;
  pixelColor: PixelColor;
  seed?: number;
  /** Breaks PDQ/perceptual video keyframes via micro zoom/crop + subtle color shift */
  antiPdq?: boolean;
  flipHorizontal?: boolean;
}

export interface AudioUniqueizeOptions {
  mode: UniqueizerMode;
  hasBackground: boolean;
}

export interface TextUniqueizeOptions {
  mode: UniqueizerMode;
  seed?: number;
  /** Inserts invisible Word Joiner / CGJ / ZWNJ characters inside words to break keyword detection */
  stealthTokens?: boolean;
}

export interface TextUniqueizeToken {
  text: string;
  replaced: boolean;
  stealth?: boolean;
}

export interface TextUniqueizeResult {
  output: string;
  totalChars: number;
  eligibleChars: number;
  replacedChars: number;
  zeroWidthCount: number;
  totalWords: number;
  shieldedWords: number;
  ratio: number;
  replacedIndices: number[];
  tokens: TextUniqueizeToken[];
}

export interface OverlayPixel {
  x: number;
  y: number;
  size: number;
  rgb: [number, number, number];
  ffmpegColor: string;
}

export const DEFAULT_IMAGE_OPTIONS: ImageUniqueizeOptions = {
  mode: "normal",
  noise: 6,
  pixels: true,
  pixelCount: 24,
  pixelSize: 0.6,
  pixelColor: "white",
  coverOpacityPct: 7,
  geometricShift: "off",
  antiDctGradient: false,
  antiOcrGrid: "off",
  colorJitter: false,
  deepBinaryStrip: true,
  flipHorizontal: false,
};

export const DEFAULT_VIDEO_OPTIONS: VideoUniqueizeOptions = {
  mode: "normal",
  hasCover: false,
  sequence: false,
  hasSecondVideo: false,
  blackDuration: 10,
  pixels: false,
  pixelCount: 24,
  pixelSize: 0.6,
  pixelColor: "white",
  antiPdq: false,
  flipHorizontal: false,
};

export const DEFAULT_AUDIO_OPTIONS: AudioUniqueizeOptions = {
  mode: "normal",
  hasBackground: false,
};

export const HOMOGLYPHS: Record<string, string> = {
  a: "\u0430", // Cyrillic Small A
  c: "\u0441", // Cyrillic Small ES
  d: "\u0501", // Cyrillic Small Komi DE
  e: "\u0435", // Cyrillic Small IE
  g: "\u0261", // Latin Small Script G
  h: "\u04BB", // Cyrillic Small Shha
  i: "\u0456", // Cyrillic Small Byelorussian-Ukrainian I
  j: "\u0458", // Cyrillic Small JE
  l: "\u217C", // Small Roman Numeral Fifty
  n: "\u0578", // Armenian Small Now
  o: "\u043E", // Cyrillic Small O
  p: "\u0440", // Cyrillic Small ER
  q: "\u051B", // Cyrillic Small QA
  s: "\u0455", // Cyrillic Small DZE
  u: "\u057D", // Armenian Small Seh
  v: "\u03BD", // Greek Small Nu (visually matches v in sans-serif)
  w: "\u051D", // Cyrillic Small WE
  x: "\u0445", // Cyrillic Small HA
  y: "\u0443", // Cyrillic Small U
  A: "\u0410", // Cyrillic Capital A
  B: "\u0412", // Cyrillic Capital VE
  C: "\u0421", // Cyrillic Capital ES
  E: "\u0415", // Cyrillic Capital IE
  H: "\u041D", // Cyrillic Capital EN
  I: "\u2160", // Roman Numeral One
  J: "\u0408", // Cyrillic Capital JE
  K: "\u041A", // Cyrillic Capital KA
  M: "\u041C", // Cyrillic Capital EM
  N: "\u039D", // Greek Capital Nu
  O: "\u041E", // Cyrillic Capital O
  P: "\u0420", // Cyrillic Capital ER
  S: "\u0405", // Cyrillic Capital DZE
  T: "\u0422", // Cyrillic Capital TE
  X: "\u0425", // Cyrillic Capital HA
  Y: "\u04AE", // Cyrillic Capital Straight U
  Z: "\u0396", // Greek Capital Zeta
  // PT-BR accented letters (homoglyph base + Unicode combining diacritic)
  "\u00E1": "\u0430\u0301", // á
  "\u00E0": "\u0430\u0300", // à
  "\u00E2": "\u0430\u0302", // â
  "\u00E3": "\u0430\u0303", // ã
  "\u00E9": "\u0435\u0301", // é
  "\u00EA": "\u0435\u0302", // ê
  "\u00ED": "\u0456\u0301", // í
  "\u00F3": "\u043E\u0301", // ó
  "\u00F4": "\u043E\u0302", // ô
  "\u00F5": "\u043E\u0303", // õ
  "\u00FA": "\u057D\u0301", // ú
  "\u00E7": "\u0441\u0327", // ç
  "\u00C1": "\u0410\u0301", // Á
  "\u00C0": "\u0410\u0300", // À
  "\u00C2": "\u0410\u0302", // Â
  "\u00C3": "\u0410\u0303", // Ã
  "\u00C9": "\u0415\u0301", // É
  "\u00CA": "\u0415\u0302", // Ê
  "\u00CD": "\u2160\u0301", // Í
  "\u00D3": "\u041E\u0301", // Ó
  "\u00D4": "\u041E\u0302", // Ô
  "\u00D5": "\u041E\u0303", // Õ
  "\u00DA": "\u0423\u0301", // Ú
  "\u00C7": "\u0421\u0327", // Ç
};

const STEALTH_JOINERS = ["\u2060", "\u200C", "\u034F"] as const; // Word Joiner, ZWNJ, Combining Grapheme Joiner

const PIXEL_PALETTE: Record<Exclude<PixelColor, "multi">, { rgb: [number, number, number]; hex: string }> = {
  white: { rgb: [255, 255, 255], hex: "white" },
  red: { rgb: [255, 59, 48], hex: "0xff3b30" },
  green: { rgb: [52, 199, 89], hex: "0x34c759" },
  blue: { rgb: [56, 189, 248], hex: "0x38bdf8" },
};

const MULTI_COLORS: Array<Exclude<PixelColor, "multi">> = ["white", "red", "green", "blue"];

/**
 * Deterministic 32-bit PRNG (Mulberry32). When seed is omitted, generates a fresh random seed.
 */
export function createPrng(seed?: number): { seed: number; next: () => number } {
  const actualSeed =
    typeof seed === "number" && Number.isFinite(seed)
      ? Math.trunc(seed) >>> 0
      : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1;
  let state = actualSeed;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { seed: actualSeed, next };
}

export function randomSeed(): number {
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    return (arr[0] ?? 1) || 1;
  }
  return Math.max(1, Math.floor(Math.random() * 0x7fffffff));
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function uniqueOutputFilename(originalName: string, forcedExt?: string): string {
  const clean = (originalName || "criativo").replace(/^.*[\\/]/, "");
  const dot = clean.lastIndexOf(".");
  const stem = dot > 0 ? clean.slice(0, dot) : clean;
  const origExt = dot > 0 ? clean.slice(dot + 1).toLowerCase() : "png";
  const ext = (forcedExt || origExt).replace(/^\./, "").toLowerCase();
  const prefixed = stem.startsWith("unique-") ? stem : `unique-${stem}`;
  return `${prefixed}.${ext}`;
}

export function imageMimeFromFilename(filename: string): "image/png" | "image/jpeg" | "image/webp" {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/png";
}

/**
 * Resize -4px on both width and height (per prompt: 1080->1076, 1254->1250), with safe minimum floor.
 */
export function calcImageResize(width: number, height: number): { width: number; height: number } {
  return {
    width: Math.max(16, Math.round(width) - 4),
    height: Math.max(16, Math.round(height) - 4),
  };
}

/**
 * Calibrated noise probability & magnitude curve from PROMPT-MEDIA-UNIQUEIZER.md:
 * - noise=0 -> 0%
 * - noise=6 -> ~76% subpixels (+1/+2, ~85% +1 / ~15% +2, plus 0.03% -1..-6)
 * - noise=12 -> ~90% (+1..+3)
 * - noise=20 -> ~98% (+1..+5)
 */
export function calibratedNoiseParams(mode: UniqueizerMode, rawNoise: number): {
  probability: number;
  maxPositiveStep: number;
  hueShiftDegrees: number;
} {
  if (mode === "basic") {
    return { probability: 0, maxPositiveStep: 0, hueShiftDegrees: 0 };
  }
  const effectiveNoise = clampNumber(
    mode === "aggressive" ? Math.max(rawNoise, 10) : rawNoise,
    0,
    20,
  );
  let probability = 0;
  if (effectiveNoise <= 0) probability = 0;
  else if (effectiveNoise <= 6) probability = (effectiveNoise / 6) * 0.76;
  else if (effectiveNoise <= 12) probability = 0.76 + ((effectiveNoise - 6) / 6) * 0.14;
  else probability = 0.90 + ((effectiveNoise - 12) / 8) * 0.08;

  const maxPositiveStep =
    effectiveNoise <= 0
      ? 0
      : effectiveNoise <= 6
      ? 2
      : effectiveNoise <= 12
      ? 3
      : 5;

  const hueShiftDegrees = mode === "aggressive" ? 7 : 0;
  return { probability, maxPositiveStep, hueShiftDegrees };
}

function rotateRgbHue(r: number, g: number, b: number, degrees: number): [number, number, number] {
  if (!degrees) return [r, g, b];
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const k = 1 / 3;
  const sqrtK = Math.sqrt(k);

  const m00 = cos + (1 - cos) / 3;
  const m01 = k * (1 - cos) - sqrtK * sin;
  const m02 = k * (1 - cos) + sqrtK * sin;
  const m10 = k * (1 - cos) + sqrtK * sin;
  const m11 = cos + k * (1 - cos);
  const m12 = k * (1 - cos) - sqrtK * sin;
  const m20 = k * (1 - cos) - sqrtK * sin;
  const m21 = k * (1 - cos) + sqrtK * sin;
  const m22 = cos + k * (1 - cos);

  return [
    Math.min(255, Math.max(0, Math.round(r * m00 + g * m01 + b * m02))),
    Math.min(255, Math.max(0, Math.round(r * m10 + g * m11 + b * m12))),
    Math.min(255, Math.max(0, Math.round(r * m20 + g * m21 + b * m22))),
  ];
}

/**
 * Applies pixel-level calibrated noise (+ optional aggressive hue shift) directly onto RGBA buffer.
 * Returns summary stats so unit tests and the UI can verify channel change distribution.
 */
export function applyImageNoiseToRgba(
  rgba: Uint8ClampedArray,
  mode: UniqueizerMode,
  noiseLevel: number,
  seed?: number,
): { seed: number; totalChannels: number; modifiedChannels: number } {
  const prng = createPrng(seed);
  const { probability, maxPositiveStep, hueShiftDegrees } = calibratedNoiseParams(mode, noiseLevel);
  const totalPixels = Math.floor(rgba.length / 4);
  const totalChannels = totalPixels * 3;

  if (probability === 0 && hueShiftDegrees === 0) {
    return { seed: prng.seed, totalChannels, modifiedChannels: 0 };
  }

  let modifiedChannels = 0;

  for (let p = 0; p < totalPixels; p++) {
    const base = p * 4;
    let r = rgba[base];
    let g = rgba[base + 1];
    let b = rgba[base + 2];

    if (hueShiftDegrees !== 0) {
      const [hr, hg, hb] = rotateRgbHue(r, g, b, hueShiftDegrees);
      if (hr !== r) modifiedChannels++;
      if (hg !== g) modifiedChannels++;
      if (hb !== b) modifiedChannels++;
      r = hr;
      g = hg;
      b = hb;
    }

    if (probability > 0) {
      const channels = [r, g, b];
      for (let c = 0; c < 3; c++) {
        let delta = 0;
        const roll = prng.next();
        if (roll < 0.0003) {
          delta = -(1 + Math.floor(prng.next() * 6));
        } else if (prng.next() < probability) {
          if (maxPositiveStep <= 2) {
            delta = prng.next() < 0.855 ? 1 : 2;
          } else {
            delta = prng.next() < 0.72 ? 1 : 2 + Math.floor(prng.next() * (maxPositiveStep - 1));
          }
        }
        if (delta !== 0) {
          let nextVal = channels[c] + delta;
          if (nextVal > 255 || nextVal < 0) {
            nextVal = channels[c] - delta;
          }
          nextVal = Math.min(255, Math.max(0, nextVal));
          if (nextVal !== channels[c] && hueShiftDegrees === 0) {
            modifiedChannels++;
          }
          channels[c] = nextVal;
        }
      }
      r = channels[0];
      g = channels[1];
      b = channels[2];
    }

    rgba[base] = r;
    rgba[base + 1] = g;
    rgba[base + 2] = b;
  }

  return { seed: prng.seed, totalChannels, modifiedChannels };
}

export function generateOverlayPixels(params: {
  width: number;
  height: number;
  count: number;
  size: number;
  color: PixelColor;
  seed?: number;
}): OverlayPixel[] {
  const prng = createPrng(params.seed);
  const count = Math.round(clampNumber(params.count, 0, 500));
  const size = clampNumber(params.size, 0.2, 8);
  const width = Math.max(16, params.width);
  const height = Math.max(16, params.height);

  const list: OverlayPixel[] = [];
  for (let i = 0; i < count; i++) {
    const key =
      params.color === "multi"
        ? MULTI_COLORS[Math.floor(prng.next() * MULTI_COLORS.length)]
        : params.color;
    const spec = PIXEL_PALETTE[key] ?? PIXEL_PALETTE.white;
    const x = Math.max(1, Math.min(width - 2, prng.next() * (width - 2)));
    const y = Math.max(1, Math.min(height - 2, prng.next() * (height - 2)));
    list.push({
      x,
      y,
      size,
      rgb: spec.rgb,
      ffmpegColor: spec.hex,
    });
  }
  return list;
}

/**
 * Replaces eligible Latin/PT-BR characters with visually identical Unicode homoglyphs,
 * and optionally inserts zero-width/CGJ stealth joiners inside words to break keyword matchers.
 * Modes: basic (~40%), normal (~75%), aggressive (100%). Max 50,000 chars.
 */
export function uniqueizeText(input: string, options: TextUniqueizeOptions): TextUniqueizeResult {
  const safeInput = (input ?? "").slice(0, 50_000);
  const ratioTarget =
    options.mode === "basic" ? 0.4 : options.mode === "aggressive" ? 1.0 : 0.75;
  const useStealth = options.stealthTokens ?? false;
  const prng = createPrng(options.seed);

  let eligibleChars = 0;
  let replacedChars = 0;
  let zeroWidthCount = 0;
  const replacedIndices: number[] = [];
  const tokens: TextUniqueizeToken[] = [];
  const parts = safeInput.split(/(\s+)/);

  let totalWords = 0;
  let shieldedWords = 0;

  for (const part of parts) {
    if (!part) continue;
    if (/^\s+$/.test(part)) {
      tokens.push({ text: part, replaced: false });
      continue;
    }

    totalWords++;
    let wordAltered = false;
    const chars = Array.from(part);

    for (let idx = 0; idx < chars.length; idx++) {
      const ch = chars[idx];
      const sub = HOMOGLYPHS[ch];
      if (!sub) {
        tokens.push({ text: ch, replaced: false });
      } else {
        eligibleChars++;
        if (options.mode === "aggressive" || prng.next() < ratioTarget) {
          replacedIndices.push(tokens.length);
          tokens.push({ text: sub, replaced: true });
          replacedChars++;
          wordAltered = true;
        } else {
          tokens.push({ text: ch, replaced: false });
        }
      }

      if (useStealth && idx < chars.length - 1 && /[\p{L}\p{N}]/u.test(ch) && /[\p{L}\p{N}]/u.test(chars[idx + 1])) {
        const shouldInsert =
          options.mode === "aggressive" || idx === 0 || prng.next() < 0.65;
        if (shouldInsert) {
          const joiner = STEALTH_JOINERS[Math.floor(prng.next() * STEALTH_JOINERS.length)];
          tokens.push({ text: joiner, replaced: false, stealth: true });
          zeroWidthCount++;
          wordAltered = true;
        }
      }
    }

    if (wordAltered) shieldedWords++;
  }

  return {
    output: tokens.map((t) => t.text).join(""),
    totalChars: safeInput.length,
    eligibleChars,
    replacedChars,
    zeroWidthCount,
    totalWords,
    shieldedWords,
    ratio: eligibleChars > 0 ? replacedChars / eligibleChars : 0,
    replacedIndices,
    tokens,
  };
}

export function evenDim(value: number, delta: number): number {
  const reduced = Math.max(16, Math.round(value) - delta);
  return reduced % 2 === 0 ? reduced : reduced - 1;
}

export function buildVideoFilterChain(params: {
  mode: UniqueizerMode;
  width: number;
  height: number;
  pixels: boolean;
  pixelCount: number;
  pixelSize: number;
  pixelColor: PixelColor;
  seed?: number;
  antiPdq?: boolean;
  flipHorizontal?: boolean;
}): { targetWidth: number; targetHeight: number; vf: string } {
  const deltaW = params.mode === "basic" ? 4 : 6;
  const deltaH = params.mode === "aggressive" ? 6 : params.mode === "normal" ? 2 : 4;
  const targetWidth = evenDim(params.width, deltaW);
  const targetHeight = evenDim(params.height, deltaH);

  const filters: string[] = [];

  if (params.antiPdq) {
    // Micro-zoom + asymmetric crop shifts macroblocks & keyframes without visibly distorting the creative
    filters.push(
      `scale=trunc(${targetWidth}*1.025/2)*2:trunc(${targetHeight}*1.025/2)*2`,
      `crop=${targetWidth}:${targetHeight}:2:2`,
      `eq=brightness=0.015:contrast=1.025:saturation=1.03`,
    );
  } else {
    filters.push(`scale=${targetWidth}:${targetHeight}`);
  }

  filters.push("setsar=1");

  if (params.flipHorizontal) {
    filters.push("hflip");
  }

  if (params.mode === "aggressive") {
    filters.push("hue=h=10");
  }

  if (params.pixels) {
    const boxList = generateOverlayPixels({
      width: targetWidth,
      height: targetHeight,
      count: params.pixelCount,
      size: params.pixelSize,
      color: params.pixelColor,
      seed: params.seed,
    });
    const boxSide = Math.max(1, Math.round(params.pixelSize));
    for (const p of boxList) {
      filters.push(
        `drawbox=x=${Math.round(p.x)}:y=${Math.round(p.y)}:w=${boxSide}:h=${boxSide}:color=${p.ffmpegColor}:t=fill`,
      );
    }
  }

  return { targetWidth, targetHeight, vf: filters.join(",") };
}

/**
 * 64-bit Difference Hash (dHash) over 9x8 downsampled luminance grid -> 16-char hex string.
 * Lets us measure how strongly a processed creative breaks perceptual hash matching.
 */
export function computeDHash64(rgba: Uint8ClampedArray, width: number, height: number): string {
  const cols = 9;
  const rows = 8;
  const lum: number[] = new Array(cols * rows);

  for (let y = 0; y < rows; y++) {
    const yStart = Math.floor((y * height) / rows);
    const yEnd = Math.max(yStart + 1, Math.floor(((y + 1) * height) / rows));
    for (let x = 0; x < cols; x++) {
      const xStart = Math.floor((x * width) / cols);
      const xEnd = Math.max(xStart + 1, Math.floor(((x + 1) * width) / cols));
      let sum = 0;
      let cnt = 0;
      for (let py = yStart; py < yEnd; py++) {
        for (let px = xStart; px < xEnd; px++) {
          const idx = (py * width + px) * 4;
          sum += rgba[idx] * 0.299 + rgba[idx + 1] * 0.587 + rgba[idx + 2] * 0.114;
          cnt++;
        }
      }
      lum[y * cols + x] = cnt > 0 ? sum / cnt : 0;
    }
  }

  let hex = "";
  let nibble = 0;
  let bitInNibble = 0;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < 8; x++) {
      const bit = lum[y * cols + x] > lum[y * cols + x + 1] ? 1 : 0;
      nibble = (nibble << 1) | bit;
      bitInNibble++;
      if (bitInNibble === 4) {
        hex += nibble.toString(16);
        nibble = 0;
        bitInNibble = 0;
      }
    }
  }
  return hex;
}

export function hammingDistanceHex(a: string, b: string): number {
  const len = Math.min(a.length, b.length);
  let dist = 0;
  for (let i = 0; i < len; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x > 0) {
      dist += x & 1;
      x >>= 1;
    }
  }
  return dist;
}

const JPEG_STRIP_MARKERS = new Set([0xe1, 0xe2, 0xec, 0xed, 0xee, 0xfe]);
const PNG_STRIP_CHUNKS = new Set(["tEXt", "zTXt", "iTXt", "eXIf", "tIME", "caBX"]);

/**
 * Removes residual binary metadata segments (EXIF, XMP, ICC profile, Photoshop, Comments, C2PA)
 * directly from JPEG / PNG byte containers without recompressing pixels.
 */
export function stripImageBinaryMetadata(bytes: Uint8Array, mimeType: string): Uint8Array {
  if (mimeType === "image/jpeg" && bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    const chunks: Uint8Array[] = [bytes.subarray(0, 2)];
    let pos = 2;
    while (pos < bytes.length - 1) {
      if (bytes[pos] !== 0xff) {
        chunks.push(bytes.subarray(pos));
        break;
      }
      let markerPos = pos + 1;
      while (markerPos < bytes.length && bytes[markerPos] === 0xff) markerPos++;
      if (markerPos >= bytes.length) break;
      const marker = bytes[markerPos];
      // Start of Scan (0xDA) or EOI (0xD9): copy remainder untouched
      if (marker === 0xda || marker === 0xd9) {
        chunks.push(bytes.subarray(pos));
        break;
      }
      // Standalone markers without length
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        chunks.push(bytes.subarray(pos, markerPos + 1));
        pos = markerPos + 1;
        continue;
      }
      if (markerPos + 2 >= bytes.length) {
        chunks.push(bytes.subarray(pos));
        break;
      }
      const segLen = (bytes[markerPos + 1] << 8) | bytes[markerPos + 2];
      const nextPos = markerPos + 1 + segLen;
      if (segLen < 2 || nextPos > bytes.length) {
        chunks.push(bytes.subarray(pos));
        break;
      }
      if (!JPEG_STRIP_MARKERS.has(marker)) {
        chunks.push(bytes.subarray(pos, nextPos));
      }
      pos = nextPos;
    }
    const total = chunks.reduce((acc, c) => acc + c.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    return out;
  }

  if (
    mimeType === "image/png" &&
    bytes.length > 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    const chunks: Uint8Array[] = [bytes.subarray(0, 8)];
    let pos = 8;
    while (pos + 12 <= bytes.length) {
      const len =
        ((bytes[pos] << 24) >>> 0) | (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3];
      const end = pos + 12 + len;
      if (end > bytes.length) {
        chunks.push(bytes.subarray(pos));
        break;
      }
      const type = String.fromCharCode(bytes[pos + 4], bytes[pos + 5], bytes[pos + 6], bytes[pos + 7]);
      if (!PNG_STRIP_CHUNKS.has(type)) {
        chunks.push(bytes.subarray(pos, end));
      }
      pos = end;
      if (type === "IEND") break;
    }
    const total = chunks.reduce((acc, c) => acc + c.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    return out;
  }

  return bytes;
}

export function buildAudioFfmpegArgs(params: {
  inputName: string;
  outputName: string;
  mode: UniqueizerMode;
  backgroundName?: string;
}): string[] {
  const args: string[] = ["-i", params.inputName];
  if (params.backgroundName) {
    args.push("-stream_loop", "-1", "-i", params.backgroundName);
  }

  const ext = (params.outputName.split(".").pop() || "mp3").toLowerCase();
  const bitrate = params.mode === "basic" ? "128k" : params.mode === "normal" ? "160k" : "192k";
  const isAgg = params.mode === "aggressive";

  if (params.backgroundName && isAgg) {
    args.push(
      "-filter_complex",
      "[1:a]volume=0.1[bg];[0:a][bg]amix=inputs=2:duration=first,asetrate=44100*1.005,aresample=44100[aout]",
      "-map",
      "[aout]",
    );
  } else if (params.backgroundName) {
    args.push(
      "-filter_complex",
      "[1:a]volume=0.1[bg];[0:a][bg]amix=inputs=2:duration=first[aout]",
      "-map",
      "[aout]",
    );
  } else if (isAgg) {
    args.push("-af", "asetrate=44100*1.005,aresample=44100");
  }

  if (ext === "wav") {
    args.push("-c:a", "pcm_s16le");
  } else if (ext === "mp3") {
    args.push("-c:a", "libmp3lame", "-b:a", bitrate);
  } else {
    args.push("-c:a", "aac", "-b:a", bitrate);
  }

  args.push("-map_metadata", "-1", "-y", params.outputName);
  return args;
}

export function buildMetadataStripFfmpegArgs(inputName: string, outputName: string): string[] {
  return ["-i", inputName, "-map_metadata", "-1", "-c", "copy", "-y", outputName];
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Generates the standalone Python CLI script specified by PROMPT-MEDIA-UNIQUEIZER.md
 * so members can also download and run batch jobs locally in terminal if desired.
 */
export function buildUniqueizePythonScript(): string {
  return `#!/usr/bin/env python3
"""uniqueize.py — Gerado pela aba Criativo do Nebula Members"""
import argparse
import os
import random
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

try:
    import numpy as np
    from PIL import Image, ImageDraw
except ImportError:
    np = None
    Image = None
    ImageDraw = None

HOMOGLYPHS = {
    'a': '\\u0430', 'e': '\\u0435', 'o': '\\u043e', 'p': '\\u0440', 'c': '\\u0441',
    'x': '\\u0445', 'y': '\\u0443', 'i': '\\u0456', 's': '\\u0455',
    'A': '\\u0410', 'B': '\\u0412', 'C': '\\u0421', 'E': '\\u0415', 'H': '\\u041d',
    'K': '\\u041a', 'M': '\\u041c', 'O': '\\u041e', 'P': '\\u0420', 'T': '\\u0422',
    'X': '\\u0425', 'j': '\\u0458', 'g': '\\u0261', 'l': '\\u217c', 'I': '\\u2160',
    'd': '\\u0501', 'n': '\\u0578', 'u': '\\u057d',
}

PIXEL_COLORS = {
    'white': (255, 255, 255),
    'red': (255, 59, 48),
    'green': (52, 199, 89),
    'blue': (56, 189, 248),
}


def resolve_output_path(input_path: Path, explicit_output: str | None, output_dir: str | None, forced_ext: str | None = None) -> Path:
    if explicit_output:
        out = Path(explicit_output)
        out.parent.mkdir(parents=True, exist_ok=True)
        return out
    ext = forced_ext or input_path.suffix
    name = f"unique-{input_path.stem}{ext}"
    base_dir = Path(output_dir) if output_dir else input_path.parent
    base_dir.mkdir(parents=True, exist_ok=True)
    return base_dir / name


def process_image(files, args):
    if Image is None or np is None:
        sys.exit("Instale Pillow e numpy: pip install pillow numpy")
    for idx, f in enumerate(files):
        p = Path(f)
        rng = random.Random(args.seed + idx if args.seed is not None else None)
        if args.seed is not None:
            np.random.seed(args.seed + idx)
        with Image.open(p) as im:
            fmt = im.format or "PNG"
            has_alpha = im.mode in ("RGBA", "LA")
            base = im.convert("RGBA" if has_alpha else "RGB")
            w, h = max(16, base.width - 4), max(16, base.height - 4)
            base = base.resize((w, h), Image.Resampling.LANCZOS)

            if args.cover:
                with Image.open(args.cover) as cov:
                    cov_rgba = cov.convert("RGBA").resize((w, h), Image.Resampling.LANCZOS)
                    alpha_scale = 0.08
                    cov_arr = np.array(cov_rgba, dtype=np.float32)
                    cov_arr[:, :, 3] = cov_arr[:, :, 3] * alpha_scale
                    base_rgba = base.convert("RGBA")
                    base_rgba = Image.alpha_composite(base_rgba, Image.fromarray(cov_arr.astype(np.uint8), "RGBA"))
                    base = base_rgba if has_alpha else base_rgba.convert("RGB")

            if args.mode in ("normal", "aggressive"):
                arr = np.array(base, dtype=np.int16)
                rgb = arr[:, :, :3]
                lvl = max(args.noise, 10) if args.mode == "aggressive" else args.noise
                prob = 0.0 if lvl <= 0 else (lvl / 6 * 0.76 if lvl <= 6 else (0.76 + (lvl - 6) / 6 * 0.14 if lvl <= 12 else 0.90 + (lvl - 12) / 8 * 0.08))
                noise = np.zeros_like(rgb, dtype=np.int16)
                mask = np.random.random(rgb.shape) < prob
                noise[mask] = np.random.choice([1, 1, 1, 1, 1, 2], size=rgb.shape)[mask]
                neg_mask = np.random.random(rgb.shape) < 0.0003
                noise[neg_mask] = np.random.choice([-1, -2, -3, -4, -5, -6], size=rgb.shape)[neg_mask]
                arr[:, :, :3] = np.clip(rgb + noise, 0, 255)
                base = Image.fromarray(arr.astype(np.uint8), base.mode)

            if args.pixels == "on" and args.pixel_count > 0:
                draw = ImageDraw.Draw(base)
                for _ in range(args.pixel_count):
                    c_key = rng.choice(list(PIXEL_COLORS.keys())) if args.pixel_color == "multi" else args.pixel_color
                    color = PIXEL_COLORS.get(c_key, (255, 255, 255))
                    x = rng.uniform(1, max(2, w - 2))
                    y = rng.uniform(1, max(2, h - 2))
                    r = max(0.3, args.pixel_size / 2)
                    draw.ellipse((x - r, y - r, x + r, y + r), fill=color)

            out = resolve_output_path(p, args.output if len(files) == 1 else None, args.output_dir)
            save_kwargs = {}
            if fmt.upper() in ("JPEG", "JPG", "WEBP"):
                save_kwargs["quality"] = 95
            if fmt.upper() in ("JPEG", "PNG", "WEBP"):
                save_kwargs["exif"] = b""
            if fmt.upper() == "JPEG" and base.mode == "RGBA":
                base = base.convert("RGB")
            base.save(out, format=fmt, **save_kwargs)
            print(out)


def has_ffmpeg() -> bool:
    return shutil.which("ffmpeg") is not None


def process_video(files, args):
    if not has_ffmpeg():
        print("FFmpeg não encontrado no PATH. Pulando vídeo.", file=sys.stderr)
        return
    for f in files:
        p = Path(f)
        out = resolve_output_path(p, args.output if len(files) == 1 else None, args.output_dir, ".mp4")
        dw = 4 if args.mode == "basic" else 6
        dh = 4 if args.mode == "basic" else (6 if args.mode == "aggressive" else 2)
        vf = [f"scale=trunc((iw-{dw})/2)*2:trunc((ih-{dh})/2)*2,setsar=1"]
        if args.mode == "aggressive":
            vf.append("hue=h=10")
        cmd = ["ffmpeg", "-i", str(p), "-vf", ",".join(vf), "-c:v", "libx264", "-crf", "23" if args.mode == "basic" else "21", "-pix_fmt", "yuv420p", "-c:a", "aac"]
        if args.mode in ("normal", "aggressive"):
            cmd += ["-ar", "48000"]
        cmd += ["-map_metadata", "-1", "-y", str(out)]
        subprocess.run(cmd, check=True, stdout=None if args.verbose else subprocess.DEVNULL, stderr=None if args.verbose else subprocess.DEVNULL)
        print(out)


def process_audio(files, args):
    if not has_ffmpeg():
        print("FFmpeg não encontrado no PATH. Pulando áudio.", file=sys.stderr)
        return
    for f in files:
        p = Path(f)
        out = resolve_output_path(p, args.output if len(files) == 1 else None, args.output_dir)
        cmd = ["ffmpeg", "-i", str(p)]
        if args.background:
            cmd += ["-stream_loop", "-1", "-i", args.background]
        if args.background and args.mode == "aggressive":
            cmd += ["-filter_complex", "[1:a]volume=0.1[bg];[0:a][bg]amix=inputs=2:duration=first,asetrate=44100*1.005,aresample=44100[aout]", "-map", "[aout]"]
        elif args.background:
            cmd += ["-filter_complex", "[1:a]volume=0.1[bg];[0:a][bg]amix=inputs=2:duration=first[aout]", "-map", "[aout]"]
        elif args.mode == "aggressive":
            cmd += ["-af", "asetrate=44100*1.005,aresample=44100"]
        cmd += ["-b:a", "128k" if args.mode == "basic" else "160k", "-map_metadata", "-1", "-y", str(out)]
        subprocess.run(cmd, check=True, stdout=None if args.verbose else subprocess.DEVNULL, stderr=None if args.verbose else subprocess.DEVNULL)
        print(out)


def process_text(args):
    text = Path(args.file).read_text(encoding="utf-8") if args.file else (args.text or "")
    text = text[:50000]
    rng = random.Random(args.seed)
    prob = 0.3 if args.mode == "basic" else (1.0 if args.mode == "aggressive" else 0.6)
    res = "".join(HOMOGLYPHS[c] if c in HOMOGLYPHS and (args.mode == "aggressive" or rng.random() < prob) else c for c in text)
    print(res)


def process_metadata(files, args):
    for f in files:
        p = Path(f)
        ext = p.suffix.lower()
        out = resolve_output_path(p, None, args.output_dir)
        if ext in (".png", ".jpg", ".jpeg", ".webp") and Image is not None:
            with Image.open(p) as im:
                clean = Image.new(im.mode, im.size)
                clean.putdata(list(im.getdata()))
                clean.save(out, format=im.format or "PNG", exif=b"")
            print(out)
        elif has_ffmpeg():
            subprocess.run(["ffmpeg", "-i", str(p), "-map_metadata", "-1", "-c", "copy", "-y", str(out)], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            print(out)


def main():
    parser = argparse.ArgumentParser(description="Media Uniqueizer CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)

    for name in ("image", "video", "audio", "metadata"):
        sp = sub.add_parser(name)
        sp.add_argument("files", nargs="+")
        sp.add_argument("--mode", choices=["basic", "normal", "aggressive"], default="normal")
        sp.add_argument("-o", "--output")
        sp.add_argument("--output-dir")
        sp.add_argument("--seed", type=int)
        sp.add_argument("--verbose", action="store_true")
        if name == "image":
            sp.add_argument("--noise", type=int, default=6)
            sp.add_argument("--pixels", choices=["on", "off"], default="on")
            sp.add_argument("--pixel-count", type=int, default=24)
            sp.add_argument("--pixel-size", type=float, default=0.6)
            sp.add_argument("--pixel-color", choices=["white", "red", "green", "blue", "multi"], default="white")
            sp.add_argument("--cover")
        elif name == "video":
            sp.add_argument("--cover")
            sp.add_argument("--sequence", action="store_true")
            sp.add_argument("--black-duration", type=int, default=10)
            sp.add_argument("--second-video")
            sp.add_argument("--pixels", choices=["on", "off"], default="off")
            sp.add_argument("--pixel-count", type=int, default=24)
            sp.add_argument("--pixel-size", type=float, default=0.6)
            sp.add_argument("--pixel-color", choices=["white", "red", "green", "blue", "multi"], default="white")
        elif name == "audio":
            sp.add_argument("--background")

    tp = sub.add_parser("text")
    tp.add_argument("text", nargs="?")
    tp.add_argument("--file")
    tp.add_argument("--mode", choices=["basic", "normal", "aggressive"], default="normal")
    tp.add_argument("--seed", type=int)

    args = parser.parse_args()
    if args.cmd == "image": process_image(args.files, args)
    elif args.cmd == "video": process_video(args.files, args)
    elif args.cmd == "audio": process_audio(args.files, args)
    elif args.cmd == "text": process_text(args)
    elif args.cmd == "metadata": process_metadata(args.files, args)


if __name__ == "__main__":
    main()
`;
}

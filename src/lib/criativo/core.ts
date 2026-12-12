/**
 * Pure core for the Criativo (Media Uniqueizer) feature.
 * No DOM / browser / FFmpeg runtime dependencies so tests/criativo.mjs runs directly in Node.
 */

export type UniqueizerMode = "basic" | "normal" | "aggressive";
export type PixelColor = "white" | "red" | "green" | "blue" | "multi";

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
}

export interface AudioUniqueizeOptions {
  mode: UniqueizerMode;
  hasBackground: boolean;
}

export interface TextUniqueizeOptions {
  mode: UniqueizerMode;
  seed?: number;
}

export interface TextUniqueizeResult {
  output: string;
  totalChars: number;
  eligibleChars: number;
  replacedChars: number;
  ratio: number;
  replacedIndices: number[];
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
};

export const DEFAULT_AUDIO_OPTIONS: AudioUniqueizeOptions = {
  mode: "normal",
  hasBackground: false,
};

export const HOMOGLYPHS: Record<string, string> = {
  a: "\u0430", // Cyrillic Small A
  e: "\u0435", // Cyrillic Small IE
  o: "\u043E", // Cyrillic Small O
  p: "\u0440", // Cyrillic Small ER
  c: "\u0441", // Cyrillic Small ES
  x: "\u0445", // Cyrillic Small HA
  y: "\u0443", // Cyrillic Small U
  i: "\u0456", // Cyrillic Small Byelorussian-Ukrainian I
  s: "\u0455", // Cyrillic Small DZE
  A: "\u0410", // Cyrillic Capital A
  B: "\u0412", // Cyrillic Capital VE
  C: "\u0421", // Cyrillic Capital ES
  E: "\u0415", // Cyrillic Capital IE
  H: "\u041D", // Cyrillic Capital EN
  K: "\u041A", // Cyrillic Capital KA
  M: "\u041C", // Cyrillic Capital EM
  O: "\u041E", // Cyrillic Capital O
  P: "\u0420", // Cyrillic Capital ER
  T: "\u0422", // Cyrillic Capital TE
  X: "\u0425", // Cyrillic Capital HA
  j: "\u0458", // Cyrillic Small JE
  g: "\u0261", // Latin Small Script G
  l: "\u217C", // Small Roman Numeral Fifty
  I: "\u2160", // Roman Numeral One
  d: "\u0501", // Cyrillic Small Komi DE
  n: "\u0578", // Armenian Small Now
  u: "\u057D", // Armenian Small Seh
};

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
 * Replaces eligible Latin characters with visually identical Unicode homoglyphs.
 * Modes: basic (~30%), normal (~60%), aggressive (100%). Max 50,000 chars.
 */
export function uniqueizeText(input: string, options: TextUniqueizeOptions): TextUniqueizeResult {
  const safeInput = (input ?? "").slice(0, 50_000);
  const ratioTarget =
    options.mode === "basic" ? 0.3 : options.mode === "aggressive" ? 1.0 : 0.6;
  const prng = createPrng(options.seed);

  let eligibleChars = 0;
  let replacedChars = 0;
  const replacedIndices: number[] = [];
  const outChars: string[] = [];

  for (let i = 0; i < safeInput.length; i++) {
    const ch = safeInput[i];
    const sub = HOMOGLYPHS[ch];
    if (!sub) {
      outChars.push(ch);
      continue;
    }
    eligibleChars++;
    if (options.mode === "aggressive" || prng.next() < ratioTarget) {
      outChars.push(sub);
      replacedChars++;
      replacedIndices.push(i);
    } else {
      outChars.push(ch);
    }
  }

  return {
    output: outChars.join(""),
    totalChars: safeInput.length,
    eligibleChars,
    replacedChars,
    ratio: eligibleChars > 0 ? replacedChars / eligibleChars : 0,
    replacedIndices,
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
}): { targetWidth: number; targetHeight: number; vf: string } {
  const deltaW = params.mode === "basic" ? 4 : 6;
  const deltaH = params.mode === "aggressive" ? 6 : params.mode === "normal" ? 2 : 4;
  const targetWidth = evenDim(params.width, deltaW);
  const targetHeight = evenDim(params.height, deltaH);

  const filters: string[] = [`scale=${targetWidth}:${targetHeight},setsar=1`];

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

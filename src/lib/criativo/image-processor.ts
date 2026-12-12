import {
  applyImageNoiseToRgba,
  calcImageResize,
  clampNumber,
  generateOverlayPixels,
  imageMimeFromFilename,
  randomSeed,
  uniqueOutputFilename,
  type ImageUniqueizeOptions,
} from "./core";

export interface ProcessedImageResult {
  id: string;
  originalName: string;
  outputName: string;
  mimeType: string;
  origWidth: number;
  origHeight: number;
  outWidth: number;
  outHeight: number;
  origSize: number;
  outSize: number;
  origHash: string;
  outHash: string;
  modifiedRatio: number;
  seed: number;
  durationMs: number;
  originalUrl: string;
  previewUrl: string;
  diffUrl?: string;
  blob: Blob;
}

export async function sha256Hex(input: Blob | ArrayBuffer): Promise<string> {
  const buf = input instanceof Blob ? await input.arrayBuffer() : input;
  if (typeof crypto === "undefined" || !crypto.subtle) {
    // Minimal deterministic fallback when crypto.subtle is unavailable
    const bytes = new Uint8Array(buf);
    let h = 2166136261;
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
  }
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function loadImageSource(file: File): Promise<{
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    const bmp = await createImageBitmap(file);
    return {
      source: bmp,
      width: bmp.width,
      height: bmp.height,
      cleanup: () => bmp.close(),
    };
  }
  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(`Não foi possível decodificar a imagem "${file.name}".`));
    el.src = url;
  });
  return {
    source: img,
    width: img.naturalWidth,
    height: img.naturalHeight,
    cleanup: () => URL.revokeObjectURL(url),
  };
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality = 0.95): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Falha ao exportar a imagem processada."));
      },
      mimeType,
      mimeType === "image/png" ? undefined : quality,
    );
  });
}

export async function uniqueizeImageFile(
  file: File,
  options: ImageUniqueizeOptions,
  coverFile?: File | null,
): Promise<ProcessedImageResult> {
  const start = performance.now();
  const seed = typeof options.seed === "number" ? options.seed : randomSeed();
  const origHash = await sha256Hex(file);
  const decoded = await loadImageSource(file);

  try {
    const { width: outWidth, height: outHeight } = calcImageResize(decoded.width, decoded.height);
    const canvas = document.createElement("canvas");
    canvas.width = outWidth;
    canvas.height = outHeight;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Contexto Canvas 2D indisponível neste navegador.");

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(decoded.source, 0, 0, outWidth, outHeight);
    const baselineSnapshot = ctx.getImageData(0, 0, outWidth, outHeight).data;

    if (coverFile) {
      const cover = await loadImageSource(coverFile);
      try {
        ctx.save();
        ctx.globalAlpha = clampNumber(options.coverOpacityPct, 1, 25) / 100;
        ctx.drawImage(cover.source, 0, 0, outWidth, outHeight);
        ctx.restore();
      } finally {
        cover.cleanup();
      }
    }

    let modifiedRatio = 0;
    if (options.mode !== "basic") {
      const imageData = ctx.getImageData(0, 0, outWidth, outHeight);
      const stats = applyImageNoiseToRgba(imageData.data, options.mode, options.noise, seed);
      ctx.putImageData(imageData, 0, 0);
      modifiedRatio = stats.totalChannels > 0 ? stats.modifiedChannels / stats.totalChannels : 0;
    }

    if (options.pixels && options.pixelCount > 0) {
      const list = generateOverlayPixels({
        width: outWidth,
        height: outHeight,
        count: options.pixelCount,
        size: options.pixelSize,
        color: options.pixelColor,
        seed: seed + 17,
      });
      const radius = Math.max(0.55, options.pixelSize / 2);
      for (const px of list) {
        ctx.fillStyle = `rgb(${px.rgb[0]}, ${px.rgb[1]}, ${px.rgb[2]})`;
        ctx.beginPath();
        ctx.arc(px.x, px.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Build 25x amplified difference map so subtle noise & micro-pixels can be visually inspected
    let diffUrl: string | undefined;
    try {
      const finalData = ctx.getImageData(0, 0, outWidth, outHeight).data;
      const diffCanvas = document.createElement("canvas");
      diffCanvas.width = outWidth;
      diffCanvas.height = outHeight;
      const dCtx = diffCanvas.getContext("2d");
      if (dCtx) {
        const diffImg = dCtx.createImageData(outWidth, outHeight);
        const dst = diffImg.data;
        for (let i = 0; i < finalData.length; i += 4) {
          const dr = Math.abs(finalData[i] - baselineSnapshot[i]);
          const dg = Math.abs(finalData[i + 1] - baselineSnapshot[i + 1]);
          const db = Math.abs(finalData[i + 2] - baselineSnapshot[i + 2]);
          if (dr === 0 && dg === 0 && db === 0) {
            dst[i] = 8;
            dst[i + 1] = 12;
            dst[i + 2] = 16;
          } else {
            dst[i] = Math.min(255, dr * 25 + 24);
            dst[i + 1] = Math.min(255, dg * 25 + 24);
            dst[i + 2] = Math.min(255, db * 25 + 24);
          }
          dst[i + 3] = 255;
        }
        dCtx.putImageData(diffImg, 0, 0);
        const diffBlob = await canvasToBlob(diffCanvas, "image/png");
        diffUrl = URL.createObjectURL(diffBlob);
      }
    } catch {
      diffUrl = undefined;
    }

    const mimeType = imageMimeFromFilename(file.name);
    const blob = await canvasToBlob(canvas, mimeType, 0.95);
    const outHash = await sha256Hex(blob);

    return {
      id: `${file.name}-${seed}-${Math.random().toString(36).slice(2, 7)}`,
      originalName: file.name,
      outputName: uniqueOutputFilename(file.name),
      mimeType,
      origWidth: decoded.width,
      origHeight: decoded.height,
      outWidth,
      outHeight,
      origSize: file.size,
      outSize: blob.size,
      origHash,
      outHash,
      modifiedRatio,
      seed,
      durationMs: Math.round(performance.now() - start),
      originalUrl: URL.createObjectURL(file),
      previewUrl: URL.createObjectURL(blob),
      diffUrl,
      blob,
    };
  } finally {
    decoded.cleanup();
  }
}

/**
 * Pure metadata strip for images: keeps exact original dimensions & pixel data while erasing EXIF/C2PA.
 */
export async function stripImageMetadataFile(file: File): Promise<ProcessedImageResult> {
  const start = performance.now();
  const origHash = await sha256Hex(file);
  const decoded = await loadImageSource(file);

  try {
    const canvas = document.createElement("canvas");
    canvas.width = decoded.width;
    canvas.height = decoded.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Contexto Canvas 2D indisponível neste navegador.");

    ctx.drawImage(decoded.source, 0, 0);
    const mimeType = imageMimeFromFilename(file.name);
    const blob = await canvasToBlob(canvas, mimeType, 0.98);
    const outHash = await sha256Hex(blob);

    return {
      id: `meta-${file.name}-${Date.now()}`,
      originalName: file.name,
      outputName: uniqueOutputFilename(file.name),
      mimeType,
      origWidth: decoded.width,
      origHeight: decoded.height,
      outWidth: decoded.width,
      outHeight: decoded.height,
      origSize: file.size,
      outSize: blob.size,
      origHash,
      outHash,
      modifiedRatio: 0,
      seed: 0,
      durationMs: Math.round(performance.now() - start),
      originalUrl: URL.createObjectURL(file),
      previewUrl: URL.createObjectURL(blob),
      blob,
    };
  } finally {
    decoded.cleanup();
  }
}

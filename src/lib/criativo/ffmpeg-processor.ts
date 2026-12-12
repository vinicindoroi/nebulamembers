import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";
import {
  buildAudioFfmpegArgs,
  buildMetadataStripFfmpegArgs,
  buildVideoFilterChain,
  clampNumber,
  randomSeed,
  uniqueOutputFilename,
  type AudioUniqueizeOptions,
  type VideoUniqueizeOptions,
} from "./core";
import { sha256Hex } from "./image-processor";

export interface FfmpegProgressHooks {
  onStatus?: (message: string) => void;
  onProgress?: (percent: number) => void;
  onLog?: (line: string) => void;
}

export interface ProcessedMediaResult {
  id: string;
  kind: "video" | "audio" | "metadata";
  originalName: string;
  outputName: string;
  mimeType: string;
  origSize: number;
  outSize: number;
  origHash: string;
  outHash: string;
  width?: number;
  height?: number;
  durationSec?: number;
  durationMs: number;
  originalUrl: string;
  previewUrl: string;
  blob: Blob;
}

const CORE_BASES = [
  "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm",
  "https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm",
];

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoading: Promise<FFmpeg> | null = null;
let cachedWorkerUrl: string | null = null;

/**
 * Self-contained ESM module worker implementing @ffmpeg/ffmpeg's message protocol so
 * Vite dev (optimizeDeps) and Cloudflare SSR builds never fail to resolve ./worker.js.
 */
function getFfmpegWorkerUrl(): string {
  if (cachedWorkerUrl) return cachedWorkerUrl;
  const source = `
    let ffmpeg;
    const MSG = {
      LOAD: "LOAD", EXEC: "EXEC", FFPROBE: "FFPROBE", WRITE_FILE: "WRITE_FILE",
      READ_FILE: "READ_FILE", DELETE_FILE: "DELETE_FILE", RENAME: "RENAME",
      CREATE_DIR: "CREATE_DIR", LIST_DIR: "LIST_DIR", DELETE_DIR: "DELETE_DIR",
      ERROR: "ERROR", PROGRESS: "PROGRESS", LOG: "LOG", MOUNT: "MOUNT", UNMOUNT: "UNMOUNT"
    };
    const load = async ({ coreURL }) => {
      const first = !ffmpeg;
      const mod = await import(coreURL);
      const createCore = mod.default || self.createFFmpegCore;
      if (!createCore) throw new Error("failed to import ffmpeg-core.js");
      ffmpeg = await createCore({ mainScriptUrlOrBlob: coreURL });
      ffmpeg.setLogger((data) => self.postMessage({ type: MSG.LOG, data }));
      ffmpeg.setProgress((data) => self.postMessage({ type: MSG.PROGRESS, data }));
      return first;
    };
    self.onmessage = async ({ data: { id, type, data: payload } }) => {
      const trans = [];
      let data;
      try {
        if (type !== MSG.LOAD && !ffmpeg) throw new Error("ffmpeg is not loaded");
        switch (type) {
          case MSG.LOAD: data = await load(payload); break;
          case MSG.EXEC:
            ffmpeg.setTimeout(payload.timeout ?? -1);
            ffmpeg.exec(...payload.args);
            data = ffmpeg.ret;
            ffmpeg.reset();
            break;
          case MSG.FFPROBE:
            ffmpeg.setTimeout(payload.timeout ?? -1);
            ffmpeg.ffprobe(...payload.args);
            data = ffmpeg.ret;
            ffmpeg.reset();
            break;
          case MSG.WRITE_FILE: ffmpeg.FS.writeFile(payload.path, payload.data); data = true; break;
          case MSG.READ_FILE: data = ffmpeg.FS.readFile(payload.path, { encoding: payload.encoding }); break;
          case MSG.DELETE_FILE: ffmpeg.FS.unlink(payload.path); data = true; break;
          case MSG.RENAME: ffmpeg.FS.rename(payload.oldPath, payload.newPath); data = true; break;
          case MSG.CREATE_DIR: ffmpeg.FS.mkdir(payload.path); data = true; break;
          case MSG.LIST_DIR: {
            const names = ffmpeg.FS.readdir(payload.path);
            data = names.map((name) => {
              const stat = ffmpeg.FS.stat(payload.path + "/" + name);
              return { name, isDir: ffmpeg.FS.isDir(stat.mode) };
            });
            break;
          }
          case MSG.DELETE_DIR: ffmpeg.FS.rmdir(payload.path); data = true; break;
          case MSG.MOUNT: {
            const fs = ffmpeg.FS.filesystems[payload.fsType];
            data = fs ? (ffmpeg.FS.mount(fs, payload.options, payload.mountPoint), true) : false;
            break;
          }
          case MSG.UNMOUNT: ffmpeg.FS.unmount(payload.mountPoint); data = true; break;
          default: throw new Error("unknown message type");
        }
      } catch (e) {
        self.postMessage({ id, type: MSG.ERROR, data: String(e) });
        return;
      }
      if (data instanceof Uint8Array) trans.push(data.buffer);
      self.postMessage({ id, type, data }, trans);
    };
  `;
  cachedWorkerUrl = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
  return cachedWorkerUrl;
}

async function ensureFfmpeg(hooks?: FfmpegProgressHooks): Promise<FFmpeg> {
  if (typeof window === "undefined") {
    throw new Error("FFmpeg WASM só pode ser executado no navegador.");
  }
  if (ffmpegInstance?.loaded) return ffmpegInstance;
  if (ffmpegLoading) return ffmpegLoading;

  ffmpegLoading = (async () => {
    hooks?.onStatus?.("Baixando e inicializando motor FFmpeg WASM...");
    const classWorkerURL = getFfmpegWorkerUrl();
    let lastError: unknown;

    for (const base of CORE_BASES) {
      const ff = new FFmpeg();
      try {
        const coreURL = await toBlobURL(`${base}/ffmpeg-core.js`, "text/javascript");
        const wasmURL = await toBlobURL(`${base}/ffmpeg-core.wasm`, "application/wasm");
        await ff.load({ classWorkerURL, coreURL, wasmURL });
        ffmpegInstance = ff;
        hooks?.onStatus?.("Motor FFmpeg pronto.");
        return ff;
      } catch (err) {
        ff.terminate();
        lastError = err;
      }
    }

    ffmpegLoading = null;
    throw new Error(
      lastError instanceof Error
        ? `Não foi possível inicializar o FFmpeg WASM: ${lastError.message}`
        : "Não foi possível carregar o FFmpeg WASM.",
    );
  })();

  return ffmpegLoading;
}

async function safeDelete(ff: FFmpeg, path: string) {
  try {
    await ff.deleteFile(path);
  } catch {
    // ignore missing file
  }
}

function readUint8Blob(data: Uint8Array | string, mimeType: string): Blob {
  if (typeof data === "string") {
    return new Blob([new TextEncoder().encode(data)], { type: mimeType });
  }
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  return new Blob([copy.buffer], { type: mimeType });
}

async function probeVideoMeta(file: File): Promise<{ width: number; height: number; duration: number }> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.muted = true;
      const done = (w: number, h: number, d: number) => resolve({ width: w, height: h, duration: d });
      const timer = window.setTimeout(() => done(1080, 1920, 0), 5000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        done(video.videoWidth || 1080, video.videoHeight || 1920, Number.isFinite(video.duration) ? video.duration : 0);
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        done(1080, 1920, 0);
      };
      video.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function fileExt(name: string, fallback: string): string {
  const m = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m?.[1] || fallback;
}

function attachHooks(ff: FFmpeg, hooks?: FfmpegProgressHooks) {
  const onLog = ({ message }: { message: string }) => {
    hooks?.onLog?.(message);
  };
  const onProgress = ({ progress }: { progress: number }) => {
    const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));
    hooks?.onProgress?.(pct);
  };
  ff.on("log", onLog);
  ff.on("progress", onProgress);
  return () => {
    ff.off("log", onLog);
    ff.off("progress", onProgress);
  };
}

export async function uniqueizeVideoFile(
  file: File,
  options: VideoUniqueizeOptions,
  extras?: {
    coverFile?: File | null;
    secondVideoFile?: File | null;
  },
  hooks?: FfmpegProgressHooks,
): Promise<ProcessedMediaResult> {
  const start = performance.now();
  const origHash = await sha256Hex(file);
  const meta = await probeVideoMeta(file);
  const seed = typeof options.seed === "number" ? options.seed : randomSeed();
  const ff = await ensureFfmpeg(hooks);
  const detach = attachHooks(ff, hooks);

  const inExt = fileExt(file.name, "mp4");
  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const inName = `in_${stamp}.${inExt}`;
  const mainName = `main_${stamp}.mp4`;
  const coverName = `cover_${stamp}.${extras?.coverFile ? fileExt(extras.coverFile.name, "png") : "png"}`;
  const coverClip = `cover_clip_${stamp}.mp4`;
  const secondIn = `second_in_${stamp}.${extras?.secondVideoFile ? fileExt(extras.secondVideoFile.name, "mp4") : "mp4"}`;
  const secondNorm = `second_norm_${stamp}.mp4`;
  const blackClip = `black_${stamp}.mp4`;
  const listFile = `list_${stamp}.txt`;
  const finalOut = `out_${stamp}.mp4`;

  const createdFiles = [inName, mainName, coverName, coverClip, secondIn, secondNorm, blackClip, listFile, finalOut];

  try {
    hooks?.onStatus?.("Carregando arquivos para memória local...");
    await ff.writeFile(inName, await fetchFile(file));

    const { targetWidth, targetHeight, vf } = buildVideoFilterChain({
      mode: options.mode,
      width: meta.width,
      height: meta.height,
      pixels: options.pixels,
      pixelCount: options.pixelCount,
      pixelSize: options.pixelSize,
      pixelColor: options.pixelColor,
      seed,
      antiPdq: options.antiPdq,
      flipHorizontal: options.flipHorizontal,
    });

    const crf = options.mode === "basic" ? "23" : "21";
    const audioRate = options.mode === "basic" ? "44100" : "48000";

    const hasSequence = options.sequence && !!extras?.secondVideoFile;
    const hasCover = !!extras?.coverFile;
    const needsGuaranteedAudio = hasCover || hasSequence;

    hooks?.onStatus?.("Re-encodando vídeo principal (H.264 + AAC)...");
    const mainTarget = hasCover || hasSequence ? mainName : finalOut;

    const encodeNormalizedVideo = async (
      srcFile: string,
      dstFile: string,
      filterExpr: string,
      includeFaststart: boolean,
    ) => {
      const faststartArgs = includeFaststart ? ["-movflags", "+faststart"] : [];
      const withAudioCode = await ff.exec([
        "-i",
        srcFile,
        "-map",
        "0:v:0",
        "-map",
        "0:a:0",
        "-vf",
        filterExpr,
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-crf",
        crf,
        "-pix_fmt",
        "yuv420p",
        "-r",
        "30",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-ac",
        "2",
        "-ar",
        audioRate,
        "-map_metadata",
        "-1",
        ...faststartArgs,
        "-y",
        dstFile,
      ]);
      if (withAudioCode === 0) return;

      // Input has no audio track: add silent audio when concatenating clips, or video-only otherwise
      const fallbackArgs = needsGuaranteedAudio
        ? [
            "-i",
            srcFile,
            "-f",
            "lavfi",
            "-i",
            `anullsrc=channel_layout=stereo:sample_rate=${audioRate}`,
            "-map",
            "0:v:0",
            "-map",
            "1:a:0",
            "-vf",
            filterExpr,
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-crf",
            crf,
            "-pix_fmt",
            "yuv420p",
            "-r",
            "30",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-shortest",
            "-map_metadata",
            "-1",
            ...faststartArgs,
            "-y",
            dstFile,
          ]
        : [
            "-i",
            srcFile,
            "-an",
            "-vf",
            filterExpr,
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-crf",
            crf,
            "-pix_fmt",
            "yuv420p",
            "-r",
            "30",
            "-map_metadata",
            "-1",
            ...faststartArgs,
            "-y",
            dstFile,
          ];
      const fallbackCode = await ff.exec(fallbackArgs);
      if (fallbackCode !== 0) {
        throw new Error(`FFmpeg encerrou com código ${fallbackCode} ao processar ${srcFile}.`);
      }
    };

    await encodeNormalizedVideo(inName, mainTarget, vf, !needsGuaranteedAudio);

    if (hasCover || hasSequence) {
      const concatList: string[] = [];

      if (hasCover && extras?.coverFile) {
        hooks?.onStatus?.("Gerando frame inicial de camuflagem (0.5s)...");
        await ff.writeFile(coverName, await fetchFile(extras.coverFile));
        const coverExit = await ff.exec([
          "-loop",
          "1",
          "-i",
          coverName,
          "-f",
          "lavfi",
          "-i",
          `anullsrc=channel_layout=stereo:sample_rate=${audioRate}`,
          "-t",
          "0.5",
          "-vf",
          `scale=${targetWidth}:${targetHeight}:force_original_aspect_ratio=decrease,pad=${targetWidth}:${targetHeight}:(ow-iw)/2:(oh-ih)/2:black,setsar=1,fps=30,format=yuv420p`,
          "-c:v",
          "libx264",
          "-preset",
          "ultrafast",
          "-crf",
          crf,
          "-c:a",
          "aac",
          "-b:a",
          "128k",
          "-shortest",
          "-y",
          coverClip,
        ]);
        if (coverExit === 0) concatList.push(`file '${coverClip}'`);
      }

      concatList.push(`file '${mainName}'`);

      if (hasSequence && extras?.secondVideoFile) {
        const blackSec = Math.round(clampNumber(options.blackDuration, 1, 3600));
        hooks?.onStatus?.(`Gerando tela preta de ${blackSec}s + segundo vídeo...`);
        const blackExit = await ff.exec([
          "-f",
          "lavfi",
          "-i",
          `color=c=black:s=${targetWidth}x${targetHeight}:r=30:d=${blackSec}`,
          "-f",
          "lavfi",
          "-i",
          `anullsrc=channel_layout=stereo:sample_rate=${audioRate}`,
          "-t",
          String(blackSec),
          "-c:v",
          "libx264",
          "-preset",
          "ultrafast",
          "-crf",
          crf,
          "-pix_fmt",
          "yuv420p",
          "-c:a",
          "aac",
          "-b:a",
          "128k",
          "-shortest",
          "-y",
          blackClip,
        ]);
        if (blackExit !== 0) throw new Error("Falha ao criar tela preta intermediária.");
        concatList.push(`file '${blackClip}'`);

        await ff.writeFile(secondIn, await fetchFile(extras.secondVideoFile));
        await encodeNormalizedVideo(
          secondIn,
          secondNorm,
          `scale=${targetWidth}:${targetHeight}:force_original_aspect_ratio=decrease,pad=${targetWidth}:${targetHeight}:(ow-iw)/2:(oh-ih)/2:black,setsar=1`,
          false,
        );
        concatList.push(`file '${secondNorm}'`);
      }

      hooks?.onStatus?.("Concatenando blocos do vídeo final...");
      await ff.writeFile(listFile, new TextEncoder().encode(concatList.join("\n")));
      const concatExit = await ff.exec([
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        listFile,
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-crf",
        crf,
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-map_metadata",
        "-1",
        "-movflags",
        "+faststart",
        "-y",
        finalOut,
      ]);
      if (concatExit !== 0) {
        throw new Error(`Falha ao concatenar sequência do vídeo (código ${concatExit}).`);
      }
    }

    hooks?.onProgress?.(100);
    const data = await ff.readFile(finalOut);
    const blob = readUint8Blob(data, "video/mp4");
    const outHash = await sha256Hex(blob);

    return {
      id: `vid-${seed}-${Math.random().toString(36).slice(2, 6)}`,
      kind: "video",
      originalName: file.name,
      outputName: uniqueOutputFilename(file.name, "mp4"),
      mimeType: "video/mp4",
      origSize: file.size,
      outSize: blob.size,
      origHash,
      outHash,
      width: targetWidth,
      height: targetHeight,
      durationSec: meta.duration,
      durationMs: Math.round(performance.now() - start),
      originalUrl: URL.createObjectURL(file),
      previewUrl: URL.createObjectURL(blob),
      blob,
    };
  } finally {
    detach();
    await Promise.all(createdFiles.map((p) => safeDelete(ff, p)));
  }
}

function audioMimeFromExt(ext: string): string {
  switch (ext.toLowerCase()) {
    case "wav":
      return "audio/wav";
    case "m4a":
      return "audio/mp4";
    case "mp4":
      return "video/mp4";
    case "mov":
      return "video/quicktime";
    default:
      return "audio/mpeg";
  }
}

export async function uniqueizeAudioFile(
  file: File,
  options: AudioUniqueizeOptions,
  backgroundFile?: File | null,
  hooks?: FfmpegProgressHooks,
): Promise<ProcessedMediaResult> {
  const start = performance.now();
  const origHash = await sha256Hex(file);
  const ff = await ensureFfmpeg(hooks);
  const detach = attachHooks(ff, hooks);

  const ext = fileExt(file.name, "mp3");
  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const inName = `aud_in_${stamp}.${ext}`;
  const bgName = backgroundFile ? `aud_bg_${stamp}.${fileExt(backgroundFile.name, "mp3")}` : undefined;
  const outName = `aud_out_${stamp}.${ext}`;

  try {
    hooks?.onStatus?.("Processando áudio com FFmpeg...");
    await ff.writeFile(inName, await fetchFile(file));
    if (bgName && backgroundFile) {
      await ff.writeFile(bgName, await fetchFile(backgroundFile));
    }

    const args = buildAudioFfmpegArgs({
      inputName: inName,
      outputName: outName,
      mode: options.mode,
      backgroundName: bgName,
    });

    const exit = await ff.exec(args);
    if (exit !== 0) {
      throw new Error(`FFmpeg falhou ao processar áudio (código ${exit}).`);
    }

    hooks?.onProgress?.(100);
    const data = await ff.readFile(outName);
    const mimeType = audioMimeFromExt(ext);
    const blob = readUint8Blob(data, mimeType);
    const outHash = await sha256Hex(blob);

    return {
      id: `aud-${stamp}`,
      kind: "audio",
      originalName: file.name,
      outputName: uniqueOutputFilename(file.name),
      mimeType,
      origSize: file.size,
      outSize: blob.size,
      origHash,
      outHash,
      durationMs: Math.round(performance.now() - start),
      originalUrl: URL.createObjectURL(file),
      previewUrl: URL.createObjectURL(blob),
      blob,
    };
  } finally {
    detach();
    await safeDelete(ff, inName);
    if (bgName) await safeDelete(ff, bgName);
    await safeDelete(ff, outName);
  }
}

export async function stripMediaMetadataFile(
  file: File,
  hooks?: FfmpegProgressHooks,
): Promise<ProcessedMediaResult> {
  const start = performance.now();
  const origHash = await sha256Hex(file);
  const ff = await ensureFfmpeg(hooks);
  const detach = attachHooks(ff, hooks);

  const ext = fileExt(file.name, "mp4");
  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const inName = `meta_in_${stamp}.${ext}`;
  const outName = `meta_out_${stamp}.${ext}`;

  try {
    hooks?.onStatus?.(`Removendo metadados de ${file.name}...`);
    await ff.writeFile(inName, await fetchFile(file));
    const exit = await ff.exec(buildMetadataStripFfmpegArgs(inName, outName));
    if (exit !== 0) {
      throw new Error(`FFmpeg não conseguiu copiar/limpar metadados de ${file.name}.`);
    }

    const data = await ff.readFile(outName);
    const mimeType = file.type || audioMimeFromExt(ext);
    const blob = readUint8Blob(data, mimeType);
    const outHash = await sha256Hex(blob);

    return {
      id: `meta-${stamp}`,
      kind: "metadata",
      originalName: file.name,
      outputName: uniqueOutputFilename(file.name),
      mimeType,
      origSize: file.size,
      outSize: blob.size,
      origHash,
      outHash,
      durationMs: Math.round(performance.now() - start),
      originalUrl: URL.createObjectURL(file),
      previewUrl: URL.createObjectURL(blob),
      blob,
    };
  } finally {
    detach();
    await safeDelete(ff, inName);
    await safeDelete(ff, outName);
  }
}

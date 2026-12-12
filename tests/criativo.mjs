import assert from "node:assert/strict";
import {
  applyImageNoiseToRgba,
  buildAudioFfmpegArgs,
  buildMetadataStripFfmpegArgs,
  buildUniqueizePythonScript,
  buildVideoFilterChain,
  calcImageResize,
  computeDHash64,
  generateOverlayPixels,
  hammingDistanceHex,
  stripImageBinaryMetadata,
  uniqueOutputFilename,
  uniqueizeText,
} from "../src/lib/criativo/core.ts";

// 1. Resize always -4px in each dimension
assert.deepEqual(calcImageResize(1080, 1080), { width: 1076, height: 1076 });
assert.deepEqual(calcImageResize(1254, 1254), { width: 1250, height: 1250 });

// 2. Output naming
assert.equal(uniqueOutputFilename("ctv_032.png"), "unique-ctv_032.png");
assert.equal(uniqueOutputFilename("CV12.mov", "mp4"), "unique-CV12.mp4");

// 3. Calibrated noise at intensity 6 -> ~76% subpixels modified on midtone buffer
{
  const pxCount = 10_000;
  const buf = new Uint8ClampedArray(pxCount * 4);
  buf.fill(128);
  const res = applyImageNoiseToRgba(buf, "normal", 6, 42);
  const ratio = res.modifiedChannels / res.totalChannels;
  assert.ok(ratio > 0.72 && ratio < 0.80, `Expected ~76% modified channels, got ${ratio}`);

  // Basic mode must leave pixels untouched (resize + metadata strip only)
  const basicBuf = new Uint8ClampedArray(100 * 4);
  basicBuf.fill(200);
  const basicRes = applyImageNoiseToRgba(basicBuf, "basic", 10, 42);
  assert.equal(basicRes.modifiedChannels, 0);

  // Pure white (#FFFFFF) background must still receive subtle -1/-2 noise (not clamped away to 0 changes)
  const whiteBuf = new Uint8ClampedArray(2_000 * 4);
  whiteBuf.fill(255);
  const whiteRes = applyImageNoiseToRgba(whiteBuf, "normal", 6, 42);
  const whiteRatio = whiteRes.modifiedChannels / whiteRes.totalChannels;
  assert.ok(whiteRatio > 0.70, `Expected pure white noise ratio > 70%, got ${whiteRatio}`);
}

// 4. Aggressive mode applies subtle hue shift too
{
  const aggBuf = new Uint8ClampedArray(16 * 4);
  for (let i = 0; i < 16; i++) {
    aggBuf[i * 4] = 220;
    aggBuf[i * 4 + 1] = 180;
    aggBuf[i * 4 + 2] = 40;
    aggBuf[i * 4 + 3] = 255;
  }
  const aggRes = applyImageNoiseToRgba(aggBuf, "aggressive", 12, 99);
  assert.ok(aggRes.modifiedChannels > 0);
}

// 5. Micro-pixels generator
{
  const pixels = generateOverlayPixels({
    width: 1080,
    height: 1080,
    count: 24,
    size: 0.6,
    color: "multi",
    seed: 123,
  });
  assert.equal(pixels.length, 24);
  assert.ok(pixels.every((p) => p.x >= 1 && p.x < 1080 && p.y >= 1 && p.y < 1080));
}

// 6. Text homoglyph uniqueizer (including PT-BR accents + invisible stealth joiners)
{
  const original = "Ganhe dinheiro avaliando vídeos online";
  const aggressive = uniqueizeText(original, { mode: "aggressive", seed: 7, stealthTokens: true });
  assert.notEqual(aggressive.output, original);
  assert.equal(aggressive.replacedChars, aggressive.eligibleChars);
  assert.ok(aggressive.zeroWidthCount > 0, "Expected stealth zero-width joiners to be inserted");
  assert.equal(aggressive.shieldedWords, aggressive.totalWords);
  // Ensure accented word "vídeos" had its 'í' replaced too (100% shielded, zero raw substring match)
  assert.equal(aggressive.output.toLowerCase().includes("vídeos"), false);
  assert.equal(aggressive.output.toLowerCase().includes("dinheiro"), false);

  const basic = uniqueizeText(original, { mode: "basic", seed: 7 });
  assert.ok(basic.ratio > 0.1 && basic.ratio < 0.7);

  // Max 50,000 chars cap
  const huge = "a".repeat(60_000);
  const capped = uniqueizeText(huge, { mode: "aggressive", seed: 1 });
  assert.equal(capped.totalChars, 50_000);
}

// 7. Video & audio FFmpeg command planners
{
  const plan = buildVideoFilterChain({
    mode: "aggressive",
    width: 1080,
    height: 1920,
    pixels: true,
    pixelCount: 10,
    pixelSize: 1,
    pixelColor: "white",
    seed: 55,
    antiPdq: true,
    flipHorizontal: true,
  });
  assert.equal(plan.targetWidth, 1074);
  assert.equal(plan.targetHeight, 1914);
  assert.ok(plan.vf.includes("hue=h=10"));
  assert.ok(plan.vf.includes("drawbox="));
  assert.ok(plan.vf.includes("crop=1074:1914:2:2"));
  assert.ok(plan.vf.includes("hflip"));

  const audioArgs = buildAudioFfmpegArgs({
    inputName: "in.mp3",
    outputName: "unique-in.mp3",
    mode: "aggressive",
    backgroundName: "bg.mp3",
  });
  assert.ok(audioArgs.includes("-map_metadata"));
  assert.ok(audioArgs.join(" ").includes("asetrate=44100*1.005"));
  assert.ok(audioArgs.join(" ").includes("volume=0.1"));

  const metaArgs = buildMetadataStripFfmpegArgs("a.mp4", "unique-a.mp4");
  assert.deepEqual(metaArgs, ["-i", "a.mp4", "-map_metadata", "-1", "-c", "copy", "-y", "unique-a.mp4"]);
}

// 8. Standalone Python CLI script matches prompt structure
{
  const py = buildUniqueizePythonScript();
  assert.ok(py.includes("HOMOGLYPHS"));
  assert.ok(py.includes("argparse"));
}

// 9. Perceptual dHash & binary JPEG/PNG metadata stripping
{
  const w = 18;
  const h = 16;
  const bufA = new Uint8ClampedArray(w * h * 4);
  const bufB = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      bufA[i] = x * 12;
      bufA[i + 1] = y * 10;
      bufA[i + 2] = 50;
      bufA[i + 3] = 255;

      bufB[i] = (w - x) * 12;
      bufB[i + 1] = y * 10;
      bufB[i + 2] = 50;
      bufB[i + 3] = 255;
    }
  }
  const hA = computeDHash64(bufA, w, h);
  const hB = computeDHash64(bufB, w, h);
  assert.equal(hA.length, 16);
  assert.equal(hammingDistanceHex(hA, hA), 0);
  assert.ok(hammingDistanceHex(hA, hB) > 20);

  // Strip APP2 (ICC) & COM from synthetic JPEG container while keeping APP0 + SOS
  const fakeJpeg = new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, // APP0
    0xff, 0xe2, 0x00, 0x05, 0x49, 0x43, 0x43, // APP2 ICC (strip)
    0xff, 0xfe, 0x00, 0x04, 0x61, 0x62, // COM (strip)
    0xff, 0xda, 0x00, 0x03, 0x01, 0x11, 0xff, 0xd9, // SOS + EOI
  ]);
  const cleanJpeg = stripImageBinaryMetadata(fakeJpeg, "image/jpeg");
  assert.deepEqual(
    cleanJpeg,
    new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, 0xff, 0xda, 0x00, 0x03, 0x01, 0x11, 0xff, 0xd9]),
  );

  // Strip tEXt chunk from synthetic PNG while keeping IHDR + IEND
  const fakePng = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x01, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x00, 0x00, // IHDR (1 byte)
    0x00, 0x00, 0x00, 0x02, 0x74, 0x45, 0x58, 0x74, 0x41, 0x42, 0x00, 0x00, 0x00, 0x00, // tEXt (strip)
    0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82, // IEND
  ]);
  const cleanPng = stripImageBinaryMetadata(fakePng, "image/png");
  assert.equal(cleanPng.length, fakePng.length - 14);
}

console.log("criativo ok");

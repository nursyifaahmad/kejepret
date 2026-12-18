import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { fetchImmichAssetResponse, type ImmichAuthContext } from "./immich";
import {
  ensureDataDirs,
  getBrandingUploadsDir,
  getWatermarkCacheDir,
  resolveSafeFilePath,
} from "./paths";
import type { WatermarkPattern } from "./types";

export interface WatermarkConfig {
  text: string;
  opacity: number; // 10..75
  pattern: WatermarkPattern;
  logoPath: string;
  version: number;
}

export type WatermarkVariant = "grid" | "card" | "preview";

export const WATERMARK_VARIANT_SPECS: Record<
  WatermarkVariant,
  { maxDim: number; quality: number; immichSource: "thumbnail" | "preview" }
> = {
  // Ultra-fast mobile/low-bandwidth grid (~14-22 KB WebP, sourced from Immich 15 KB thumbnail)
  grid: { maxDim: 400, quality: 64, immichSource: "thumbnail" },
  // Crisp album cover card on homepage (~28-38 KB WebP)
  card: { maxDim: 560, quality: 68, immichSource: "preview" },
  // Lightbox detail preview (~50-75 KB WebP, 2.5x lighter than 1440px q82)
  preview: { maxDim: 960, quality: 68, immichSource: "preview" },
};

// Profile revision in cache filename so deploying optimized profiles refreshes old large caches automatically
const CACHE_PROFILE_TAG = "s1";

// In-flight deduplication + bounded concurrency to protect small VPS CPU/RAM
const inFlight = new Map<string, Promise<Buffer>>();
const MAX_CONCURRENT = 12;
let activeJobs = 0;
const waitQueue: Array<() => void> = [];

async function withConcurrencyLimit<T>(fn: () => Promise<T>): Promise<T> {
  if (activeJobs >= MAX_CONCURRENT) {
    await new Promise<void>((resolve) => waitQueue.push(resolve));
  }
  activeJobs += 1;
  try {
    return await fn();
  } finally {
    activeJobs -= 1;
    const next = waitQueue.shift();
    if (next) next();
  }
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildWatermarkSvg(
  width: number,
  height: number,
  text: string,
  opacityPercent: number,
  pattern: WatermarkPattern
): Buffer {
  const safeText = escapeXml(text.trim() || "PREVIEW");
  const alpha = Math.min(0.75, Math.max(0.1, opacityPercent / 100));
  const strokeAlpha = Math.min(0.5, alpha * 0.65);

  const shortSide = Math.min(width, height);
  const fontSize = Math.max(11, Math.round(shortSide * 0.052));
  const strokeWidth = shortSide <= 320 ? "0.9" : "1.2";
  const tileW = Math.max(140, Math.round(safeText.length * fontSize * 0.85 + 56));
  const tileH = Math.max(80, Math.round(fontSize * 4.2));

  let patternDef = "";
  let centerBlock = "";

  if (pattern === "grid") {
    patternDef = `
      <pattern id="wm" width="${tileW}" height="${tileH}" patternUnits="userSpaceOnUse">
        <line x1="0" y1="0" x2="${tileW}" y2="${tileH}" stroke="rgba(255,255,255,${(alpha * 0.35).toFixed(2)})" stroke-width="1"/>
        <line x1="${tileW}" y1="0" x2="0" y2="${tileH}" stroke="rgba(255,255,255,${(alpha * 0.35).toFixed(2)})" stroke-width="1"/>
        <text x="${tileW / 2}" y="${tileH / 2}" text-anchor="middle" dominant-baseline="central"
          font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-weight="700"
          font-size="${fontSize}" letter-spacing="1.6"
          fill="rgba(255,255,255,${alpha.toFixed(2)})"
          stroke="rgba(0,0,0,${strokeAlpha.toFixed(2)})" stroke-width="${strokeWidth}" paint-order="stroke">
          ${safeText}
        </text>
      </pattern>`;
  } else {
    const diagAlpha = pattern === "center_diagonal" ? alpha * 0.65 : alpha;
    patternDef = `
      <pattern id="wm" width="${tileW}" height="${tileH}" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
        <text x="${tileW / 2}" y="${tileH / 2}" text-anchor="middle" dominant-baseline="central"
          font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-weight="700"
          font-size="${fontSize}" letter-spacing="1.8"
          fill="rgba(255,255,255,${diagAlpha.toFixed(2)})"
          stroke="rgba(0,0,0,${(diagAlpha * 0.6).toFixed(2)})" stroke-width="${strokeWidth}" paint-order="stroke">
          ${safeText}
        </text>
      </pattern>`;

    if (pattern === "center_diagonal") {
      const heroSize = Math.max(16, Math.round(shortSide * 0.08));
      const boxW = Math.min(width * 0.86, safeText.length * heroSize * 0.72 + 40);
      const boxH = heroSize * 2.1;
      centerBlock = `
        <g transform="translate(${width / 2}, ${height / 2})">
          <rect x="${-boxW / 2}" y="${-boxH / 2}" width="${boxW}" height="${boxH}" rx="10"
            fill="rgba(0,0,0,${(alpha * 0.45).toFixed(2)})"
            stroke="rgba(255,255,255,${(alpha * 0.85).toFixed(2)})" stroke-width="1.2"/>
          <text x="0" y="0" text-anchor="middle" dominant-baseline="central"
            font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-weight="800"
            font-size="${heroSize}" letter-spacing="2.2"
            fill="rgba(255,255,255,${Math.min(0.92, alpha * 1.45).toFixed(2)})">
            ${safeText}
          </text>
        </g>`;
    }
  }

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs>${patternDef}</defs>
      <rect width="${width}" height="${height}" fill="url(#wm)" />
      ${centerBlock}
    </svg>
  `;
  return Buffer.from(svg);
}

export async function applyWatermarkToBuffer(
  inputBuffer: Buffer,
  variant: WatermarkVariant,
  config: WatermarkConfig
): Promise<Buffer> {
  const { maxDim, quality } = WATERMARK_VARIANT_SPECS[variant];

  const resizedPipeline = sharp(inputBuffer)
    .rotate()
    .resize({
      width: maxDim,
      height: maxDim,
      fit: "inside",
      withoutEnlargement: true,
    });

  const { data: baseData, info } = await resizedPipeline.toBuffer({
    resolveWithObject: true,
  });

  const width = info.width || 375;
  const height = info.height || 250;

  const composites: sharp.OverlayOptions[] = [
    {
      input: buildWatermarkSvg(width, height, config.text, config.opacity, config.pattern),
      gravity: "center",
    },
  ];

  // Optional custom PNG watermark logo overlay
  if (config.logoPath) {
    const resolvedLogo = resolveSafeFilePath(getBrandingUploadsDir(), config.logoPath);
    if (resolvedLogo && fs.existsSync(/*turbopackIgnore: true*/ resolvedLogo)) {
      try {
        const logoTargetWidth = Math.max(48, Math.round(Math.min(width, height) * 0.22));
        const logoAlpha = Math.min(0.75, Math.max(0.15, (config.opacity / 100) * 1.15));
        const logoBuf = await sharp(resolvedLogo)
          .resize({ width: logoTargetWidth, fit: "inside", withoutEnlargement: true })
          .ensureAlpha()
          .composite([
            {
              input: Buffer.from(
                `<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1" fill="rgba(255,255,255,${logoAlpha.toFixed(2)})"/></svg>`
              ),
              tile: true,
              blend: "dest-in",
            },
          ])
          .png()
          .toBuffer();

        composites.push({
          input: logoBuf,
          gravity: "southeast",
        });
      } catch {
        // Ignore broken logo file; text watermark remains intact
      }
    }
  }

  return sharp(baseData)
    .composite(composites)
    .webp({ quality, effort: 4 })
    .toBuffer();
}

function getCacheFilePath(
  albumId: string,
  assetId: string,
  variant: WatermarkVariant,
  version: number
): string {
  const albumCacheDir = path.join(getWatermarkCacheDir(), albumId);
  const cacheFilename = `${assetId}_${variant}_${CACHE_PROFILE_TAG}_v${version}.webp`;
  return path.join(albumCacheDir, cacheFilename);
}

export async function getOrCreateWatermarkedImage(params: {
  albumId: string;
  assetId: string;
  variant: WatermarkVariant;
  immichCtx: ImmichAuthContext;
  config: WatermarkConfig;
}): Promise<Buffer> {
  ensureDataDirs();
  const cachePath = getCacheFilePath(
    params.albumId,
    params.assetId,
    params.variant,
    params.config.version
  );

  if (fs.existsSync(/*turbopackIgnore: true*/ cachePath)) {
    return fs.promises.readFile(cachePath);
  }

  const dedupeKey = `${params.albumId}:${params.assetId}:${params.variant}:${CACHE_PROFILE_TAG}:v${params.config.version}`;
  const existingPromise = inFlight.get(dedupeKey);
  if (existingPromise) {
    return existingPromise;
  }

  const job = withConcurrencyLimit(async () => {
    if (fs.existsSync(/*turbopackIgnore: true*/ cachePath)) {
      return fs.promises.readFile(cachePath);
    }

    const immichSource = WATERMARK_VARIANT_SPECS[params.variant].immichSource;
    const res = await fetchImmichAssetResponse(params.immichCtx, params.assetId, immichSource);
    const rawBuf = Buffer.from(await res.arrayBuffer());
    const outputBuf = await applyWatermarkToBuffer(rawBuf, params.variant, params.config);

    await fs.promises.mkdir(path.dirname(cachePath), { recursive: true });
    // Atomic write via temp file to avoid partial reads under concurrency
    const tmpPath = `${cachePath}.${process.pid}.${Date.now()}.tmp`;
    await fs.promises.writeFile(tmpPath, outputBuf);
    await fs.promises.rename(tmpPath, cachePath);

    return outputBuf;
  });

  inFlight.set(dedupeKey, job);
  try {
    return await job;
  } finally {
    inFlight.delete(dedupeKey);
  }
}

const warmingAlbums = new Set<string>();

/**
 * Gently pre-warms disk watermark cache for all grid thumbnails in an album (plus its cover card)
 * in the background so buyers on slow connections get instant <5ms disk hits on their very first visit.
 */
export async function warmAlbumGridCache(params: {
  albumId: string;
  assetIds: string[];
  coverAssetId?: string | null;
  immichCtx: ImmichAuthContext;
  config: WatermarkConfig;
}): Promise<void> {
  const key = `${params.albumId}:v${params.config.version}`;
  if (warmingAlbums.has(key)) return;
  warmingAlbums.add(key);

  try {
    if (params.coverAssetId) {
      await getOrCreateWatermarkedImage({
        albumId: params.albumId,
        assetId: params.coverAssetId,
        variant: "card",
        immichCtx: params.immichCtx,
        config: params.config,
      }).catch(() => {});
    }

    const WORKER_COUNT = 3;
    let cursor = 0;

    const worker = async () => {
      while (cursor < params.assetIds.length) {
        const assetId = params.assetIds[cursor];
        cursor += 1;
        const cachePath = getCacheFilePath(
          params.albumId,
          assetId,
          "grid",
          params.config.version
        );
        if (fs.existsSync(/*turbopackIgnore: true*/ cachePath)) continue;
        try {
          await getOrCreateWatermarkedImage({
            albumId: params.albumId,
            assetId,
            variant: "grid",
            immichCtx: params.immichCtx,
            config: params.config,
          });
        } catch {
          // Skip transient errors during background pre-warm
        }
      }
    };

    await Promise.all(Array.from({ length: WORKER_COUNT }, () => worker()));
  } finally {
    warmingAlbums.delete(key);
  }
}

export async function generateWatermarkSampleImage(config: WatermarkConfig): Promise<Buffer> {
  const sampleSvg = Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 900 600">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#1e293b"/>
          <stop offset="50%" stop-color="#475569"/>
          <stop offset="100%" stop-color="#92400e"/>
        </linearGradient>
      </defs>
      <rect width="900" height="600" fill="url(#bg)"/>
      <circle cx="660" cy="180" r="140" fill="rgba(251,191,36,0.22)"/>
      <circle cx="240" cy="430" r="190" fill="rgba(255,255,255,0.08)"/>
      <text x="450" y="540" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif"
        font-size="18" fill="rgba(255,255,255,0.65)" letter-spacing="3">
        CONTOH PREVIEW FOTO ACARA (900 × 600)
      </text>
    </svg>
  `);
  const base = await sharp(sampleSvg).jpeg({ quality: 90 }).toBuffer();
  return applyWatermarkToBuffer(base, "preview", config);
}

import fs from "node:fs";
import path from "node:path";

export function getDataDir(): string {
  const configured = process.env.DATA_DIR?.trim();
  const base = configured
    ? path.isAbsolute(configured)
      ? configured
      : path.resolve(/*turbopackIgnore: true*/ process.cwd(), configured)
    : path.resolve(/*turbopackIgnore: true*/ process.cwd(), "data");
  return base;
}

export function getDbPath(): string {
  return path.join(getDataDir(), "kejepret.db");
}

export function getWatermarkCacheDir(): string {
  return path.join(getDataDir(), "cache", "watermarks");
}

export function getProofUploadsDir(): string {
  return path.join(getDataDir(), "uploads", "proofs");
}

export function getBrandingUploadsDir(): string {
  return path.join(getDataDir(), "uploads", "branding");
}

export function ensureDataDirs(): void {
  const dirs = [
    getDataDir(),
    getWatermarkCacheDir(),
    getProofUploadsDir(),
    getBrandingUploadsDir(),
  ];
  for (const dir of dirs) {
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
    }
  }
}

export function resolveSafeFilePath(baseDir: string, filename: string): string | null {
  if (!filename || filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
    return null;
  }
  const full = path.resolve(/*turbopackIgnore: true*/ baseDir, filename);
  const resolvedBase = path.resolve(/*turbopackIgnore: true*/ baseDir);
  if (!full.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return full;
}

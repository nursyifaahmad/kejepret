import dns from "node:dns";
import type { AlbumSourceType } from "./types";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // ignore in restricted runtimes
}

async function immichFetch(url: string, init: RequestInit, timeoutMs = 15_000): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await fetch(url, {
        ...init,
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      lastErr = err;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }
  const causeMsg =
    lastErr && typeof lastErr === "object" && "cause" in lastErr
      ? (lastErr as { cause?: { message?: string } }).cause?.message
      : undefined;
  const baseMsg = lastErr instanceof Error ? lastErr.message : "Gagal menghubungi server Immich";
  throw new Error(causeMsg ? `${baseMsg} (${causeMsg})` : baseMsg);
}

export interface ImmichAuthContext {
  baseUrl: string;
  sourceType: AlbumSourceType;
  apiKey?: string | null;
  shareKey?: string | null;
}

export interface ImmichAlbumSummary {
  id: string;
  albumName: string;
  description: string;
  albumThumbnailAssetId: string | null;
  assetCount: number;
  startDate: string | null;
  endDate: string | null;
  createdAt: string | null;
}

export interface ImmichSyncedAsset {
  immichAssetId: string;
  fileCreatedAt: string | null;
  capturedHour: number | null;
  aspectRatio: number;
  thumbhash: string | null;
}

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function buildImmichRequest(
  ctx: ImmichAuthContext,
  path: string,
  extraQuery?: Record<string, string>
): { url: string; headers: HeadersInit } {
  const base = normalizeBaseUrl(ctx.baseUrl);
  const url = new URL(`${base}${path.startsWith("/") ? path : `/${path}`}`);
  if (extraQuery) {
    for (const [k, v] of Object.entries(extraQuery)) {
      url.searchParams.set(k, v);
    }
  }
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (ctx.sourceType === "api_key" && ctx.apiKey) {
    headers["x-api-key"] = ctx.apiKey;
  } else if (ctx.shareKey) {
    url.searchParams.set("key", ctx.shareKey);
  }
  return { url: url.toString(), headers };
}

export function parseImmichShareUrl(
  rawInput: string,
  fallbackBaseUrl: string
): { baseUrl: string; shareKey: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error("URL atau key Share Link Immich tidak boleh kosong.");
  }

  // Direct key without URL
  if (!trimmed.includes("://") && !trimmed.includes("/")) {
    return {
      baseUrl: normalizeBaseUrl(fallbackBaseUrl),
      shareKey: trimmed,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error("Format Share Link Immich tidak valid.");
  }

  const match = parsed.pathname.match(/\/share\/([^/?#]+)/i);
  if (!match || !match[1]) {
    throw new Error("Link harus berupa Immich Share Link (contoh: https://foto.domain/share/...)");
  }

  return {
    baseUrl: `${parsed.protocol}//${parsed.host}`,
    shareKey: decodeURIComponent(match[1]),
  };
}

export async function testImmichConnection(
  baseUrl: string,
  apiKey?: string
): Promise<{
  reachable: boolean;
  version: string | null;
  authenticated: boolean;
  albumCount: number | null;
  error?: string;
}> {
  const base = normalizeBaseUrl(baseUrl);
  try {
    const vRes = await immichFetch(`${base}/api/server/version`, {}, 10_000);
    if (!vRes.ok) {
      return {
        reachable: false,
        version: null,
        authenticated: false,
        albumCount: null,
        error: `Server Immich merespons HTTP ${vRes.status}`,
      };
    }
    const vJson = (await vRes.json()) as { major?: number; minor?: number; patch?: number };
    const version =
      vJson.major !== undefined ? `${vJson.major}.${vJson.minor ?? 0}.${vJson.patch ?? 0}` : "unknown";

    if (!apiKey?.trim()) {
      return {
        reachable: true,
        version,
        authenticated: false,
        albumCount: null,
      };
    }

    const albumsRes = await immichFetch(
      `${base}/api/albums`,
      { headers: { "x-api-key": apiKey.trim(), Accept: "application/json" } },
      12_000
    );

    if (!albumsRes.ok) {
      return {
        reachable: true,
        version,
        authenticated: false,
        albumCount: null,
        error: `API Key ditolak oleh Immich (HTTP ${albumsRes.status})`,
      };
    }

    const albums = (await albumsRes.json()) as unknown[];
    return {
      reachable: true,
      version,
      authenticated: true,
      albumCount: Array.isArray(albums) ? albums.length : 0,
    };
  } catch (err) {
    return {
      reachable: false,
      version: null,
      authenticated: false,
      albumCount: null,
      error: err instanceof Error ? err.message : "Gagal menghubungi server Immich",
    };
  }
}

export async function listImmichAlbums(
  baseUrl: string,
  apiKey: string
): Promise<ImmichAlbumSummary[]> {
  if (!apiKey.trim()) {
    throw new Error("Immich API Key belum diatur.");
  }
  const base = normalizeBaseUrl(baseUrl);
  const res = await immichFetch(
    `${base}/api/albums`,
    { headers: { "x-api-key": apiKey.trim(), Accept: "application/json" } },
    15_000
  );

  if (!res.ok) {
    throw new Error(`Gagal memuat daftar album dari Immich (HTTP ${res.status})`);
  }

  const data = (await res.json()) as Array<{
    id: string;
    albumName: string;
    description?: string;
    albumThumbnailAssetId?: string | null;
    assetCount?: number;
    startDate?: string | null;
    endDate?: string | null;
    createdAt?: string | null;
  }>;

  return data
    .map((a) => ({
      id: a.id,
      albumName: a.albumName || "Album Tanpa Judul",
      description: a.description || "",
      albumThumbnailAssetId: a.albumThumbnailAssetId ?? null,
      assetCount: Number(a.assetCount ?? 0),
      startDate: a.startDate ?? null,
      endDate: a.endDate ?? null,
      createdAt: a.createdAt ?? null,
    }))
    .sort((a, b) => {
      const da = a.startDate || a.createdAt || "";
      const db = b.startDate || b.createdAt || "";
      return db.localeCompare(da);
    });
}

export async function resolveImmichShareLink(
  baseUrl: string,
  shareKey: string
): Promise<ImmichAlbumSummary> {
  const base = normalizeBaseUrl(baseUrl);
  const url = new URL(`${base}/api/shared-links/me`);
  url.searchParams.set("key", shareKey);

  const res = await immichFetch(
    url.toString(),
    { headers: { Accept: "application/json" } },
    12_000
  );

  if (!res.ok) {
    throw new Error(`Share Link Immich tidak valid atau sudah kadaluarsa (HTTP ${res.status})`);
  }

  const json = (await res.json()) as {
    type?: string;
    album?: {
      id: string;
      albumName?: string;
      description?: string;
      albumThumbnailAssetId?: string | null;
      assetCount?: number;
      startDate?: string | null;
      endDate?: string | null;
      createdAt?: string | null;
    };
  };

  if (json.type !== "ALBUM" || !json.album?.id) {
    throw new Error("Share Link Immich harus berupa link Album, bukan foto satuan.");
  }

  return {
    id: json.album.id,
    albumName: json.album.albumName || "Album Tanpa Judul",
    description: json.album.description || "",
    albumThumbnailAssetId: json.album.albumThumbnailAssetId ?? null,
    assetCount: Number(json.album.assetCount ?? 0),
    startDate: json.album.startDate ?? null,
    endDate: json.album.endDate ?? null,
    createdAt: json.album.createdAt ?? null,
  };
}

export async function getImmichAlbumMetadata(
  ctx: ImmichAuthContext,
  immichAlbumId: string
): Promise<ImmichAlbumSummary> {
  if (ctx.sourceType === "share_link" && ctx.shareKey) {
    return resolveImmichShareLink(ctx.baseUrl, ctx.shareKey);
  }
  const req = buildImmichRequest(ctx, `/api/albums/${encodeURIComponent(immichAlbumId)}`, {
    withoutAssets: "true",
  });
  const res = await immichFetch(req.url, { headers: req.headers }, 12_000);
  if (!res.ok) {
    throw new Error(`Gagal mengambil info album dari Immich (HTTP ${res.status})`);
  }
  const a = (await res.json()) as {
    id: string;
    albumName?: string;
    description?: string;
    albumThumbnailAssetId?: string | null;
    assetCount?: number;
    startDate?: string | null;
    endDate?: string | null;
    createdAt?: string | null;
  };
  return {
    id: a.id,
    albumName: a.albumName || "Album Tanpa Judul",
    description: a.description || "",
    albumThumbnailAssetId: a.albumThumbnailAssetId ?? null,
    assetCount: Number(a.assetCount ?? 0),
    startDate: a.startDate ?? null,
    endDate: a.endDate ?? null,
    createdAt: a.createdAt ?? null,
  };
}

function extractWallClockHour(isoLike: string | null | undefined): number | null {
  if (!isoLike) return null;
  // Immich v3 timeline bucket stores local camera wall-clock time as "YYYY-MM-DDTHH:mm:ss..."
  const match = isoLike.match(/T(\d{2}):/);
  if (!match) return null;
  const h = Number(match[1]);
  return Number.isInteger(h) && h >= 0 && h <= 23 ? h : null;
}

interface TimelineBucketColumnar {
  id?: string[];
  isImage?: boolean[];
  isTrashed?: boolean[];
  fileCreatedAt?: Array<string | null>;
  ratio?: Array<number | null>;
  thumbhash?: Array<string | null>;
}

export async function fetchAlbumAssetsFromImmich(
  ctx: ImmichAuthContext,
  immichAlbumId: string
): Promise<ImmichSyncedAsset[]> {
  // Primary fast path for Immich v3.x: /api/timeline/buckets -> /api/timeline/bucket
  const bucketsReq = buildImmichRequest(ctx, "/api/timeline/buckets", {
    albumId: immichAlbumId,
  });

  const bucketsRes = await immichFetch(bucketsReq.url, { headers: bucketsReq.headers }, 15_000);

  if (!bucketsRes.ok) {
    throw new Error(`Gagal membaca daftar timeline album Immich (HTTP ${bucketsRes.status})`);
  }

  const buckets = (await bucketsRes.json()) as Array<{ timeBucket: string; count: number }>;
  const collected: ImmichSyncedAsset[] = [];

  for (const bucket of buckets) {
    const bucketReq = buildImmichRequest(ctx, "/api/timeline/bucket", {
      albumId: immichAlbumId,
      timeBucket: bucket.timeBucket,
    });
    const bRes = await immichFetch(bucketReq.url, { headers: bucketReq.headers }, 20_000);
    if (!bRes.ok) {
      throw new Error(`Gagal memuat isi bucket ${bucket.timeBucket} dari Immich (HTTP ${bRes.status})`);
    }
    const data = (await bRes.json()) as TimelineBucketColumnar | Array<Record<string, unknown>>;

    if (Array.isArray(data)) {
      // Fallback if older Immich returns row array instead of columnar object
      for (const item of data) {
        const type = String(item.type ?? "IMAGE");
        if (type !== "IMAGE" || item.isTrashed === true) continue;
        const ts =
          (typeof item.localDateTime === "string" && item.localDateTime) ||
          (typeof item.fileCreatedAt === "string" && item.fileCreatedAt) ||
          null;
        collected.push({
          immichAssetId: String(item.id),
          fileCreatedAt: ts,
          capturedHour: extractWallClockHour(ts),
          aspectRatio: 1.5,
          thumbhash: typeof item.thumbhash === "string" ? item.thumbhash : null,
        });
      }
    } else if (Array.isArray(data.id)) {
      const len = data.id.length;
      for (let i = 0; i < len; i++) {
        const isImg = data.isImage ? data.isImage[i] !== false : true;
        const isTrashed = data.isTrashed ? data.isTrashed[i] === true : false;
        if (!isImg || isTrashed) continue;

        const ts = data.fileCreatedAt?.[i] ?? null;
        const rawRatio = data.ratio?.[i];
        collected.push({
          immichAssetId: data.id[i],
          fileCreatedAt: ts,
          capturedHour: extractWallClockHour(ts),
          aspectRatio:
            typeof rawRatio === "number" && Number.isFinite(rawRatio) && rawRatio > 0
              ? rawRatio
              : 1.5,
          thumbhash: data.thumbhash?.[i] ?? null,
        });
      }
    }
  }

  // Sort chronologically ascending so photo numbers #001, #002... match event timeline naturally
  collected.sort((a, b) => {
    const ta = a.fileCreatedAt || "";
    const tb = b.fileCreatedAt || "";
    if (ta !== tb) return ta.localeCompare(tb);
    return a.immichAssetId.localeCompare(b.immichAssetId);
  });

  return collected;
}

export async function fetchImmichAssetResponse(
  ctx: ImmichAuthContext,
  immichAssetId: string,
  kind: "thumbnail" | "preview" | "original"
): Promise<Response> {
  const path =
    kind === "original"
      ? `/api/assets/${encodeURIComponent(immichAssetId)}/original`
      : `/api/assets/${encodeURIComponent(immichAssetId)}/thumbnail`;

  const query =
    kind === "original"
      ? undefined
      : { size: kind === "thumbnail" ? "thumbnail" : "preview" };

  const req = buildImmichRequest(ctx, path, query);
  const res = await immichFetch(
    req.url,
    {
      headers: {
        ...(req.headers as Record<string, string>),
        Accept: "*/*",
      },
    },
    kind === "original" ? 60_000 : 20_000
  );

  if (!res.ok) {
    throw new Error(`Immich asset fetch failed (${kind}, HTTP ${res.status})`);
  }
  return res;
}

export function extractFilenameFromContentDisposition(
  headerValue: string | null,
  fallbackName: string
): string {
  if (!headerValue) return fallbackName;
  const utf8Match = headerValue.match(/filename\*=UTF-8''([^;\n]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]).replace(/[/\\:*?"<>|]/g, "_");
    } catch {
      // fall through
    }
  }
  const plainMatch = headerValue.match(/filename="?([^";\n]+)"?/i);
  if (plainMatch?.[1]) {
    return plainMatch[1].replace(/[/\\:*?"<>|]/g, "_");
  }
  return fallbackName;
}

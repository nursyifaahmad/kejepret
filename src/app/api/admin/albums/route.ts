import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  createAlbum,
  getAlbumById,
  getAppSettings,
  listAlbums,
  replaceAlbumAssets,
} from "@/lib/db";
import {
  fetchAlbumAssetsFromImmich,
  getImmichAlbumMetadata,
  parseImmichShareUrl,
  resolveImmichShareLink,
} from "@/lib/immich";
import { jsonError } from "@/lib/server-helpers";
import { warmAlbumGridCache } from "@/lib/watermark";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bundleSchema = z.object({
  qty: z.number().int().min(2).max(500),
  totalPrice: z.number().min(0),
  label: z.string().max(60).optional(),
});

const importAlbumSchema = z.object({
  sourceType: z.enum(["share_link", "api_key"]),
  shareUrl: z.string().optional(),
  immichAlbumId: z.string().optional(),
  title: z.string().trim().max(150).optional(),
  description: z.string().trim().max(500).optional(),
  eventDate: z.string().trim().nullable().optional(),
  pricePerPhoto: z.number().min(0).optional(),
  bundles: z.array(bundleSchema).optional(),
  allAlbumPrice: z.number().min(0).nullable().optional(),
  isPublished: z.boolean().optional(),
});

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }
  const settings = getAppSettings();
  const albums = listAlbums(false).map((a) => ({
    ...a,
    // Mask share key to preview only in admin list
    hasShareKey: Boolean(a.immichShareKey),
    immichShareKey: undefined,
    watermarkVersion: settings.watermarkVersion,
  }));
  return NextResponse.json({ albums });
}

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Payload JSON tidak valid.");
  }

  const parsed = importAlbumSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Data album tidak valid.");
  }

  const settings = getAppSettings();
  const data = parsed.data;

  try {
    let immichAlbumId = "";
    let shareKey: string | null = null;
    let effectiveBaseUrl = settings.immichBaseUrl;
    let remoteMeta;

    if (data.sourceType === "share_link") {
      if (!data.shareUrl?.trim()) {
        return jsonError("Masukkan Share Link album dari Immich.");
      }
      const parsedLink = parseImmichShareUrl(data.shareUrl, settings.immichBaseUrl);
      effectiveBaseUrl = parsedLink.baseUrl;
      shareKey = parsedLink.shareKey;
      remoteMeta = await resolveImmichShareLink(effectiveBaseUrl, shareKey);
      immichAlbumId = remoteMeta.id;
    } else {
      if (!settings.immichApiKey) {
        return jsonError("Immich API Key belum diatur di Pengaturan.");
      }
      if (!data.immichAlbumId?.trim()) {
        return jsonError("Pilih album dari Immich terlebih dahulu.");
      }
      immichAlbumId = data.immichAlbumId.trim();
      remoteMeta = await getImmichAlbumMetadata(
        {
          baseUrl: effectiveBaseUrl,
          sourceType: "api_key",
          apiKey: settings.immichApiKey,
        },
        immichAlbumId
      );
    }

    const immichCtx = {
      baseUrl: effectiveBaseUrl,
      sourceType: data.sourceType,
      apiKey: settings.immichApiKey,
      shareKey,
    };

    const syncedAssets = await fetchAlbumAssetsFromImmich(immichCtx, immichAlbumId);

    const album = createAlbum({
      immichAlbumId,
      sourceType: data.sourceType,
      immichShareKey: shareKey,
      title: data.title?.trim() || remoteMeta.albumName,
      description: data.description ?? remoteMeta.description,
      eventDate:
        data.eventDate !== undefined
          ? data.eventDate
          : (remoteMeta.startDate || remoteMeta.createdAt || "").slice(0, 10) || null,
      coverAssetId: remoteMeta.albumThumbnailAssetId || syncedAssets[0]?.immichAssetId || null,
      pricePerPhoto: data.pricePerPhoto ?? settings.defaultPricePerPhoto,
      bundles: data.bundles ?? [],
      allAlbumPrice: data.allAlbumPrice ?? null,
      isPublished: data.isPublished ?? true,
    });

    replaceAlbumAssets(album.id, syncedAssets, remoteMeta.albumThumbnailAssetId);
    const freshAlbum = getAlbumById(album.id)!;

    // Pre-warm lightweight grid watermark cache in the background for instant buyer browsing
    void warmAlbumGridCache({
      albumId: freshAlbum.id,
      assetIds: syncedAssets.map((a) => a.immichAssetId),
      coverAssetId: freshAlbum.coverAssetId,
      immichCtx,
      config: {
        text: settings.watermarkText,
        opacity: settings.watermarkOpacity,
        pattern: settings.watermarkPattern,
        logoPath: settings.watermarkLogoPath,
        version: settings.watermarkVersion,
      },
    }).catch((err) => console.error("[warm-cache:import]", err));

    return NextResponse.json(
      {
        album: {
          ...freshAlbum,
          hasShareKey: Boolean(freshAlbum.immichShareKey),
          immichShareKey: undefined,
        },
        syncedCount: syncedAssets.length,
      },
      { status: 201 }
    );
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Gagal mengimpor album dari Immich.",
      400
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import {
  getAlbumBySlug,
  getAlbumHourBuckets,
  getAppSettings,
  queryAlbumAssets,
} from "@/lib/db";
import { jsonError } from "@/lib/server-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const album = getAlbumBySlug(slug, true);
  if (!album) {
    return jsonError("Album tidak ditemukan atau belum dipublikasikan.", 404);
  }

  const sp = req.nextUrl.searchParams;
  const hourParam = sp.get("hour");
  const hour =
    hourParam !== null && hourParam !== "" && /^\d{1,2}$/.test(hourParam)
      ? Number(hourParam)
      : null;

  const sort = sp.get("sort") === "desc" ? "desc" : "asc";
  const searchRaw = (sp.get("search") || "").trim().replace(/^#/, "");
  const photoNumber =
    searchRaw && /^\d+$/.test(searchRaw) ? Number(searchRaw) : null;

  const page = Math.max(1, Number(sp.get("page") || "1") || 1);
  const limit = Math.min(120, Math.max(12, Number(sp.get("limit") || "60") || 60));

  const settings = getAppSettings();
  const hours = getAlbumHourBuckets(album.id);
  const result = queryAlbumAssets({
    albumId: album.id,
    hour,
    sort,
    photoNumber,
    page,
    limit,
  });

  return NextResponse.json({
    album: {
      id: album.id,
      slug: album.slug,
      title: album.title,
      description: album.description,
      eventDate: album.eventDate,
      coverAssetId: album.coverAssetId,
      pricePerPhoto: album.pricePerPhoto,
      bundles: album.bundles,
      allAlbumPrice: album.allAlbumPrice,
      assetCount: album.assetCount,
      watermarkVersion: settings.watermarkVersion,
    },
    hours,
    assets: result.items,
    pagination: {
      total: result.total,
      page: result.page,
      totalPages: result.totalPages,
      limit,
    },
  });
}

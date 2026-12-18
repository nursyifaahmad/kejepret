import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAlbumAsset, getAlbumById, getAppSettings } from "@/lib/db";
import { buildImmichContextForAlbum, jsonError } from "@/lib/server-helpers";
import { getOrCreateWatermarkedImage, type WatermarkVariant } from "@/lib/watermark";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ albumId: string; assetId: string }> }
) {
  const { albumId, assetId } = await context.params;
  const album = getAlbumById(albumId);
  if (!album) {
    return jsonError("Album tidak ditemukan.", 404);
  }

  if (!album.isPublished) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) {
      return jsonError("Album tidak tersedia.", 404);
    }
  }

  // Strictly verify asset belongs to this album (or is the album's cover asset)
  const asset = getAlbumAsset(album.id, assetId);
  if (!asset && album.coverAssetId !== assetId) {
    return jsonError("Foto tidak ditemukan dalam album ini.", 404);
  }

  const vParam = req.nextUrl.searchParams.get("v");
  const variant: WatermarkVariant =
    vParam === "preview" ? "preview" : vParam === "card" ? "card" : "grid";

  const settings = getAppSettings();
  const immichCtx = buildImmichContextForAlbum(album);

  try {
    const buffer = await getOrCreateWatermarkedImage({
      albumId: album.id,
      assetId,
      variant,
      immichCtx,
      config: {
        text: settings.watermarkText,
        opacity: settings.watermarkOpacity,
        pattern: settings.watermarkPattern,
        logoPath: settings.watermarkLogoPath,
        version: settings.watermarkVersion,
      },
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[watermark-proxy]", err);
    return jsonError("Gagal memuat preview foto dari server foto.", 502);
  }
}

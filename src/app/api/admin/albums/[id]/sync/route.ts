import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAlbumById, replaceAlbumAssets } from "@/lib/db";
import { fetchAlbumAssetsFromImmich, getImmichAlbumMetadata } from "@/lib/immich";
import { buildImmichContextForAlbum, jsonError } from "@/lib/server-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }
  const { id } = await context.params;
  const album = getAlbumById(id);
  if (!album) return jsonError("Album tidak ditemukan.", 404);

  const immichCtx = buildImmichContextForAlbum(album);
  try {
    const [meta, assets] = await Promise.all([
      getImmichAlbumMetadata(immichCtx, album.immichAlbumId).catch(() => null),
      fetchAlbumAssetsFromImmich(immichCtx, album.immichAlbumId),
    ]);
    const syncedCount = replaceAlbumAssets(
      album.id,
      assets,
      meta?.albumThumbnailAssetId ?? album.coverAssetId
    );
    const fresh = getAlbumById(album.id)!;
    return NextResponse.json({
      success: true,
      syncedCount,
      album: { ...fresh, hasShareKey: Boolean(fresh.immichShareKey), immichShareKey: undefined },
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Gagal melakukan sinkronisasi foto dari Immich.",
      502
    );
  }
}

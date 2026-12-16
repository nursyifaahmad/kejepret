import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings, listAlbums } from "@/lib/db";
import { listImmichAlbums } from "@/lib/immich";
import { jsonError } from "@/lib/server-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }

  const settings = getAppSettings();
  if (!settings.immichApiKey) {
    return jsonError(
      "Immich API Key belum diisi. Silakan isi di Pengaturan -> Koneksi Immich, atau import album menggunakan Share Link.",
      400
    );
  }

  try {
    const remoteAlbums = await listImmichAlbums(settings.immichBaseUrl, settings.immichApiKey);
    const localAlbums = listAlbums(false);
    const localMap = new Map(localAlbums.map((a) => [a.immichAlbumId, a]));

    return NextResponse.json({
      albums: remoteAlbums.map((ra) => ({
        ...ra,
        alreadyImported: localMap.has(ra.id),
        localAlbumId: localMap.get(ra.id)?.id ?? null,
      })),
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Gagal mengambil daftar album dari Immich.",
      502
    );
  }
}

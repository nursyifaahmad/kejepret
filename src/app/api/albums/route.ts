import { NextResponse } from "next/server";
import { getAppSettings, listAlbums } from "@/lib/db";
import type { PublicAlbumSummary } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const settings = getAppSettings();
  const albums = listAlbums(true);

  const payload: PublicAlbumSummary[] = albums.map((a) => ({
    id: a.id,
    slug: a.slug,
    title: a.title,
    description: a.description,
    eventDate: a.eventDate,
    coverAssetId: a.coverAssetId,
    pricePerPhoto: a.pricePerPhoto,
    bundles: a.bundles,
    allAlbumPrice: a.allAlbumPrice,
    assetCount: a.assetCount,
    watermarkVersion: settings.watermarkVersion,
  }));

  return NextResponse.json({ albums: payload });
}

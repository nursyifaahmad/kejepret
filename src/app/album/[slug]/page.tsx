import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlbumGalleryClient } from "@/components/AlbumGalleryClient";
import { Navbar } from "@/components/Navbar";
import {
  getAlbumBySlug,
  getAlbumHourBuckets,
  getPublicBrandSettings,
  queryAlbumAssets,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const album = getAlbumBySlug(slug, true);
  if (!album) return { title: "Album Tidak Ditemukan" };
  return {
    title: album.title,
    description:
      album.description ||
      `Temukan dan tebus foto resolusi penuh dari album ${album.title} (${album.assetCount} foto).`,
  };
}

export default async function AlbumPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const album = getAlbumBySlug(slug, true);
  if (!album) {
    notFound();
  }

  const brand = getPublicBrandSettings();
  const hours = getAlbumHourBuckets(album.id);
  const initial = queryAlbumAssets({
    albumId: album.id,
    sort: "asc",
    page: 1,
    limit: 60,
  });

  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      <Navbar brandName={brand.brandName} />
      <AlbumGalleryClient
        album={{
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
          watermarkVersion: brand.watermarkVersion,
        }}
        hours={hours}
        initialAssets={initial.items}
        initialTotal={initial.total}
        initialTotalPages={initial.totalPages}
      />
    </div>
  );
}

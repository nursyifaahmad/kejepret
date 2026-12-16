import { NextRequest, NextResponse } from "next/server";
import { getAlbumById, getOrderByCode, incrementOrderDownloadCount } from "@/lib/db";
import { extractFilenameFromContentDisposition, fetchImmichAssetResponse } from "@/lib/immich";
import {
  authorizeOrderAccess,
  buildImmichContextForAlbum,
  jsonError,
} from "@/lib/server-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string; assetId: string }> }
) {
  const { code, assetId } = await context.params;
  const order = getOrderByCode(code);
  if (!order) return jsonError("Pesanan tidak ditemukan.", 404);

  const auth = await authorizeOrderAccess(req, order);
  if (!auth.authorized) {
    return jsonError("Token pesanan tidak valid.", 403);
  }

  // STRICT SECURITY: Original unwatermarked photos are ONLY served once VERIFIED!
  if (order.status !== "VERIFIED") {
    return jsonError(
      "Pembayaran belum diverifikasi oleh Admin. Foto asli tanpa watermark akan terbuka otomatis setelah verifikasi.",
      403
    );
  }

  const item = order.items.find((i) => i.immichAssetId === assetId);
  if (!item) {
    return jsonError("Foto ini tidak termasuk dalam pesanan Anda.", 403);
  }

  const album = getAlbumById(item.albumId);
  if (!album) {
    return jsonError("Album sumber foto tidak lagi tersedia.", 404);
  }

  const mode = req.nextUrl.searchParams.get("mode") === "preview" ? "preview" : "download";
  const immichCtx = buildImmichContextForAlbum(album);

  try {
    const immichRes = await fetchImmichAssetResponse(
      immichCtx,
      assetId,
      mode === "preview" ? "preview" : "original"
    );

    const contentType = immichRes.headers.get("content-type") || "image/jpeg";
    const paddedNum = String(item.photoNumber).padStart(3, "0");
    const fallbackName = `Kejepret_${album.slug}_#${paddedNum}.jpg`;
    const filename = extractFilenameFromContentDisposition(
      immichRes.headers.get("content-disposition"),
      fallbackName
    );

    const headers = new Headers();
    headers.set("Content-Type", contentType);
    headers.set("Cache-Control", "private, max-age=3600");
    headers.set("X-Content-Type-Options", "nosniff");

    if (mode === "download") {
      incrementOrderDownloadCount(order.id);
      headers.set(
        "Content-Disposition",
        `attachment; filename="${filename.replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(filename)}`
      );
      const len = immichRes.headers.get("content-length");
      if (len) headers.set("Content-Length", len);
    } else {
      headers.set("Content-Disposition", "inline");
    }

    return new NextResponse(immichRes.body, {
      status: 200,
      headers,
    });
  } catch (err) {
    console.error("[original-photo-download]", err);
    return jsonError("Gagal mengambil foto asli dari server Immich.", 502);
  }
}

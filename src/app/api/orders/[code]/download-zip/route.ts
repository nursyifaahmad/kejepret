import { PassThrough, Readable } from "node:stream";
import archiver from "archiver";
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
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const order = getOrderByCode(code);
  if (!order) return jsonError("Pesanan tidak ditemukan.", 404);

  const auth = await authorizeOrderAccess(req, order);
  if (!auth.authorized) {
    return jsonError("Token pesanan tidak valid.", 403);
  }

  if (order.status !== "VERIFIED") {
    return jsonError(
      "Pembayaran belum diverifikasi oleh Admin. Unduhan ZIP hanya tersedia setelah verifikasi.",
      403
    );
  }

  if (order.items.length === 0) {
    return jsonError("Tidak ada foto dalam pesanan ini.", 400);
  }

  incrementOrderDownloadCount(order.id);

  // Store-only ZIP (level 0) because JPEGs are already compressed — makes streaming super fast & low CPU!
  const archive = archiver("zip", { zlib: { level: 0 } });
  const passthrough = new PassThrough();
  archive.pipe(passthrough);

  const usedNames = new Set<string>();

  // Stream each full-resolution original directly from Immich into the ZIP archive
  (async () => {
    try {
      for (const item of order.items) {
        const album = getAlbumById(item.albumId);
        if (!album) continue;
        const immichCtx = buildImmichContextForAlbum(album);

        try {
          const res = await fetchImmichAssetResponse(immichCtx, item.immichAssetId, "original");
          const paddedNum = String(item.photoNumber).padStart(3, "0");
          const fallbackName = `${album.slug}_#${paddedNum}.jpg`;
          let filename = extractFilenameFromContentDisposition(
            res.headers.get("content-disposition"),
            fallbackName
          );

          // Avoid duplicate filenames inside ZIP
          if (usedNames.has(filename.toLowerCase())) {
            const dot = filename.lastIndexOf(".");
            filename =
              dot > 0
                ? `${filename.slice(0, dot)}_#${paddedNum}${filename.slice(dot)}`
                : `${filename}_#${paddedNum}`;
          }
          usedNames.add(filename.toLowerCase());

          const buf = Buffer.from(await res.arrayBuffer());
          archive.append(buf, { name: filename });
        } catch (innerErr) {
          console.error("[zip-item-skip]", item.immichAssetId, innerErr);
        }
      }
      await archive.finalize();
    } catch (err) {
      archive.destroy(err instanceof Error ? err : new Error("ZIP streaming failed"));
    }
  })();

  const webStream = Readable.toWeb(passthrough) as ReadableStream<Uint8Array>;

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="Kejepret_${order.orderCode}_HD.zip"`,
      "Cache-Control": "no-store",
    },
  });
}

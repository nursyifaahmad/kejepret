import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isAdminAuthenticated } from "@/lib/auth";
import { deleteAlbum, getAlbumById, updateAlbum } from "@/lib/db";
import { jsonError } from "@/lib/server-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bundleSchema = z.object({
  qty: z.number().int().min(2).max(500),
  totalPrice: z.number().min(0),
  label: z.string().max(60).optional(),
});

const patchAlbumSchema = z.object({
  title: z.string().trim().min(1).max(150).optional(),
  slug: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(500).optional(),
  eventDate: z.string().trim().nullable().optional(),
  pricePerPhoto: z.number().min(0).optional(),
  bundles: z.array(bundleSchema).optional(),
  allAlbumPrice: z.number().min(0).nullable().optional(),
  isPublished: z.boolean().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }
  const { id } = await context.params;
  const album = getAlbumById(id);
  if (!album) return jsonError("Album tidak ditemukan.", 404);
  return NextResponse.json({
    album: { ...album, hasShareKey: Boolean(album.immichShareKey), immichShareKey: undefined },
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }
  const { id } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Payload JSON tidak valid.");
  }

  const parsed = patchAlbumSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Data update album tidak valid.");
  }

  const updated = updateAlbum(id, parsed.data);
  if (!updated) return jsonError("Album tidak ditemukan.", 404);

  return NextResponse.json({
    album: { ...updated, hasShareKey: Boolean(updated.immichShareKey), immichShareKey: undefined },
  });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }
  const { id } = await context.params;
  const ok = deleteAlbum(id);
  if (!ok) return jsonError("Album tidak ditemukan.", 404);
  return NextResponse.json({ success: true });
}

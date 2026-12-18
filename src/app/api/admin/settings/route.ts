import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isAdminAuthenticated, verifyPassword } from "@/lib/auth";
import {
  getAdminPasswordHash,
  getAppSettings,
  setAdminPassword,
  updateAppSettings,
} from "@/lib/db";
import { extractMerchantNameFromQris, isValidQrisPayload } from "@/lib/qris";
import { jsonError } from "@/lib/server-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchSettingsSchema = z.object({
  brandName: z.string().trim().min(1).max(80).optional(),
  brandTagline: z.string().trim().max(160).optional(),
  adminWhatsapp: z.string().trim().max(30).optional(),
  publicBaseUrl: z.string().trim().max(200).optional(),
  immichBaseUrl: z.string().trim().max(200).optional(),
  immichApiKey: z.string().trim().max(200).optional(),
  clearImmichApiKey: z.boolean().optional(),
  watermarkText: z.string().trim().min(1).max(80).optional(),
  watermarkOpacity: z.number().min(10).max(75).optional(),
  watermarkPattern: z.enum(["diagonal", "center_diagonal", "grid"]).optional(),
  clearWatermarkLogo: z.boolean().optional(),
  qrisRawPayload: z.string().trim().max(600).optional(),
  qrisMode: z.enum(["static", "dynamic"]).optional(),
  qrisMerchantName: z.string().trim().max(80).optional(),
  qrisUniqueCodeEnabled: z.boolean().optional(),
  defaultPricePerPhoto: z.number().min(0).max(10_000_000).optional(),
  paymentInstructions: z.string().trim().max(600).optional(),
  cashEnabled: z.boolean().optional(),
  cashInstructions: z.string().trim().max(600).optional(),
  telegramEnabled: z.boolean().optional(),
  telegramBotToken: z.string().trim().max(200).optional(),
  clearTelegramBotToken: z.boolean().optional(),
  telegramChatId: z.string().trim().max(300).optional(),
  // Optional password update
  currentPassword: z.string().optional(),
  newPassword: z.string().min(6, "Password baru minimal 6 karakter").max(120).optional(),
});

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }
  const s = getAppSettings();
  return NextResponse.json({
    settings: {
      ...s,
      hasImmichApiKey: Boolean(s.immichApiKey),
      immichApiKey: "", // never return secret in full
      hasTelegramBotToken: Boolean(s.telegramBotToken),
      telegramBotToken: "", // never return secret in full
      hasQrisImage: Boolean(s.qrisImagePath),
      hasWatermarkLogo: Boolean(s.watermarkLogoPath),
      qrisPayloadValid: s.qrisRawPayload ? isValidQrisPayload(s.qrisRawPayload) : false,
    },
  });
}

export async function PATCH(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Payload JSON tidak valid.");
  }

  const parsed = patchSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Pengaturan tidak valid.");
  }

  const d = parsed.data;

  // Handle admin password change if requested
  if (d.newPassword) {
    if (!d.currentPassword) {
      return jsonError("Masukkan password saat ini untuk mengganti password.");
    }
    if (!verifyPassword(d.currentPassword, getAdminPasswordHash())) {
      return jsonError("Password saat ini salah.", 400);
    }
    setAdminPassword(d.newPassword);
  }

  // Validate QRIS raw payload if provided
  let autoMerchant: string | undefined;
  if (d.qrisRawPayload !== undefined && d.qrisRawPayload !== "") {
    if (!isValidQrisPayload(d.qrisRawPayload)) {
      return jsonError(
        "Payload QRIS tidak valid (harus string QRIS EMVCo standar dengan CRC-16 valid)."
      );
    }
    autoMerchant = extractMerchantNameFromQris(d.qrisRawPayload) || undefined;
  }

  const patch: Parameters<typeof updateAppSettings>[0] = {};
  if (d.brandName !== undefined) patch.brandName = d.brandName;
  if (d.brandTagline !== undefined) patch.brandTagline = d.brandTagline;
  if (d.adminWhatsapp !== undefined) patch.adminWhatsapp = d.adminWhatsapp;
  if (d.publicBaseUrl !== undefined) patch.publicBaseUrl = d.publicBaseUrl;
  if (d.immichBaseUrl !== undefined) patch.immichBaseUrl = d.immichBaseUrl;
  if (d.clearImmichApiKey) {
    patch.immichApiKey = "";
  } else if (d.immichApiKey) {
    patch.immichApiKey = d.immichApiKey;
  }
  if (d.watermarkText !== undefined) patch.watermarkText = d.watermarkText;
  if (d.watermarkOpacity !== undefined) patch.watermarkOpacity = d.watermarkOpacity;
  if (d.watermarkPattern !== undefined) patch.watermarkPattern = d.watermarkPattern;
  if (d.clearWatermarkLogo) patch.watermarkLogoPath = "";
  if (d.qrisRawPayload !== undefined) patch.qrisRawPayload = d.qrisRawPayload;
  if (d.qrisMode !== undefined) patch.qrisMode = d.qrisMode;
  if (d.qrisMerchantName !== undefined) {
    patch.qrisMerchantName = d.qrisMerchantName;
  } else if (autoMerchant) {
    patch.qrisMerchantName = autoMerchant;
  }
  if (d.qrisUniqueCodeEnabled !== undefined) {
    patch.qrisUniqueCodeEnabled = d.qrisUniqueCodeEnabled;
  }
  if (d.defaultPricePerPhoto !== undefined) {
    patch.defaultPricePerPhoto = d.defaultPricePerPhoto;
  }
  if (d.paymentInstructions !== undefined) {
    patch.paymentInstructions = d.paymentInstructions;
  }
  if (d.cashEnabled !== undefined) {
    patch.cashEnabled = d.cashEnabled;
  }
  if (d.cashInstructions !== undefined) {
    patch.cashInstructions = d.cashInstructions;
  }
  if (d.telegramEnabled !== undefined) {
    patch.telegramEnabled = d.telegramEnabled;
  }
  if (d.clearTelegramBotToken) {
    patch.telegramBotToken = "";
  } else if (d.telegramBotToken) {
    patch.telegramBotToken = d.telegramBotToken;
  }
  if (d.telegramChatId !== undefined) {
    patch.telegramChatId = d.telegramChatId;
  }

  const updated = updateAppSettings(patch);
  return NextResponse.json({
    success: true,
    settings: {
      ...updated,
      hasImmichApiKey: Boolean(updated.immichApiKey),
      immichApiKey: "",
      hasTelegramBotToken: Boolean(updated.telegramBotToken),
      telegramBotToken: "",
      hasQrisImage: Boolean(updated.qrisImagePath),
      hasWatermarkLogo: Boolean(updated.watermarkLogoPath),
      qrisPayloadValid: updated.qrisRawPayload ? isValidQrisPayload(updated.qrisRawPayload) : false,
    },
  });
}

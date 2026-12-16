import fs from "node:fs";
import jsQR from "jsqr";
import QRCode from "qrcode";
import sharp from "sharp";
import { getBrandingUploadsDir, resolveSafeFilePath } from "./paths";
import { formatRupiah } from "./pricing";
import type { QrisMode } from "./types";

/**
 * CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) per EMVCo QR Code Specification (QRIS).
 */
export function crc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

interface TlvField {
  tag: string;
  value: string;
}

export function parseEmvTlv(payload: string): TlvField[] {
  const fields: TlvField[] = [];
  let i = 0;
  while (i + 4 <= payload.length) {
    const tag = payload.slice(i, i + 2);
    const lenStr = payload.slice(i + 2, i + 4);
    const len = Number(lenStr);
    if (!Number.isInteger(len) || len < 0 || i + 4 + len > payload.length) {
      throw new Error(`Invalid EMV TLV structure at offset ${i}`);
    }
    const value = payload.slice(i + 4, i + 4 + len);
    fields.push({ tag, value });
    i += 4 + len;
  }
  if (i !== payload.length) {
    throw new Error("Unexpected trailing bytes in QRIS payload");
  }
  return fields;
}

export function serializeEmvTlv(fields: TlvField[]): string {
  return fields
    .map((f) => `${f.tag}${String(f.value.length).padStart(2, "0")}${f.value}`)
    .join("");
}

export function isValidQrisPayload(payload: string): boolean {
  const trimmed = payload.trim();
  if (!trimmed.startsWith("000201") || trimmed.length < 30) return false;
  try {
    const fields = parseEmvTlv(trimmed);
    const crcField = fields.find((f) => f.tag === "63");
    if (!crcField || crcField.value.length !== 4) return false;
    const withoutCrcValue = trimmed.slice(0, -4);
    return crc16Ccitt(withoutCrcValue) === crcField.value.toUpperCase();
  } catch {
    return false;
  }
}

export function extractMerchantNameFromQris(payload: string): string | null {
  try {
    const fields = parseEmvTlv(payload.trim());
    return fields.find((f) => f.tag === "59")?.value?.trim() || null;
  } catch {
    return null;
  }
}

/**
 * Converts a static Indonesian QRIS payload into a Dynamic QRIS payload with exact IDR amount.
 */
export function convertStaticToDynamicQris(staticPayload: string, amountIdr: number): string {
  const trimmed = staticPayload.trim();
  const safeAmount = Math.round(amountIdr);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    throw new Error("Nominal pembayaran QRIS harus lebih besar dari 0.");
  }

  const fields = parseEmvTlv(trimmed).filter((f) => f.tag !== "63" && f.tag !== "54");

  // Set Point of Initiation Method (tag 01) -> "12" (Dynamic)
  const poiIdx = fields.findIndex((f) => f.tag === "01");
  if (poiIdx >= 0) {
    fields[poiIdx] = { tag: "01", value: "12" };
  } else {
    fields.splice(1, 0, { tag: "01", value: "12" });
  }

  // Insert Transaction Amount (tag 54) right after Currency Code (tag 53) or before Country Code (tag 58)
  const amountField: TlvField = { tag: "54", value: String(safeAmount) };
  const currencyIdx = fields.findIndex((f) => f.tag === "53");
  const countryIdx = fields.findIndex((f) => f.tag === "58");
  if (currencyIdx >= 0) {
    fields.splice(currencyIdx + 1, 0, amountField);
  } else if (countryIdx >= 0) {
    fields.splice(countryIdx, 0, amountField);
  } else {
    fields.push(amountField);
  }

  const bodyWithCrcTag = `${serializeEmvTlv(fields)}6304`;
  const crc = crc16Ccitt(bodyWithCrcTag);
  return `${bodyWithCrcTag}${crc}`;
}

export async function decodeQrisFromImageBuffer(imageBuffer: Buffer): Promise<string | null> {
  const scales = [1200, 800, 500];
  for (const size of scales) {
    try {
      const { data, info } = await sharp(imageBuffer)
        .rotate()
        .resize({ width: size, height: size, fit: "inside", withoutEnlargement: true })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      const decoded = jsQR(new Uint8ClampedArray(data), info.width, info.height, {
        inversionAttempts: "attemptBoth",
      });
      if (decoded?.data && decoded.data.startsWith("000201")) {
        return decoded.data.trim();
      }
    } catch {
      // Try next scale
    }
  }
  return null;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function generateOrderQrisPng(params: {
  mode: QrisMode;
  rawPayload: string;
  staticImagePath: string;
  amount: number;
  merchantName: string;
  brandName: string;
  orderCode: string;
}): Promise<{ buffer: Buffer; isDynamic: boolean } | null> {
  const cardW = 680;
  const cardH = 860;
  const qrBoxSize = 460;

  let qrVisualBuffer: Buffer | null = null;
  let isDynamic = false;

  if (params.mode === "dynamic" && params.rawPayload && isValidQrisPayload(params.rawPayload)) {
    const dynamicString = convertStaticToDynamicQris(params.rawPayload, params.amount);
    qrVisualBuffer = await QRCode.toBuffer(dynamicString, {
      type: "png",
      width: qrBoxSize,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#111827", light: "#FFFFFF" },
    });
    isDynamic = true;
  } else if (params.staticImagePath) {
    const resolved = resolveSafeFilePath(getBrandingUploadsDir(), params.staticImagePath);
    if (resolved && fs.existsSync(resolved)) {
      qrVisualBuffer = await sharp(resolved)
        .rotate()
        .resize({
          width: qrBoxSize,
          height: qrBoxSize,
          fit: "contain",
          background: { r: 255, g: 255, b: 255, alpha: 1 },
        })
        .png()
        .toBuffer();
    }
  } else if (params.rawPayload && isValidQrisPayload(params.rawPayload)) {
    qrVisualBuffer = await QRCode.toBuffer(params.rawPayload.trim(), {
      type: "png",
      width: qrBoxSize,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#111827", light: "#FFFFFF" },
    });
  }

  if (!qrVisualBuffer) {
    return null;
  }

  const merchantLabel = escapeXml(params.merchantName || params.brandName || "Kejepret");
  const amountLabel = escapeXml(formatRupiah(params.amount));
  const orderLabel = escapeXml(params.orderCode);
  const modeBadge = isDynamic
    ? "QRIS DINAMIS • NOMINAL OTOMATIS"
    : "QRIS STATIS • MASUKKAN NOMINAL TEPAT";

  const cardSvg = Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${cardW}" height="${cardH}" viewBox="0 0 ${cardW} ${cardH}">
      <rect width="${cardW}" height="${cardH}" rx="28" fill="#FFFFFF"/>
      <rect x="0" y="0" width="${cardW}" height="150" rx="28" fill="#18181B"/>
      <rect x="0" y="120" width="${cardW}" height="30" fill="#18181B"/>
      <text x="${cardW / 2}" y="54" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif"
        font-size="14" font-weight="700" fill="#F59E0B" letter-spacing="2.5">
        ${modeBadge}
      </text>
      <text x="${cardW / 2}" y="96" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif"
        font-size="28" font-weight="800" fill="#FFFFFF">
        ${merchantLabel}
      </text>
      <text x="${cardW / 2}" y="128" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif"
        font-size="15" fill="#A1A1AA">
        Kode Pesanan: ${orderLabel}
      </text>

      <rect x="94" y="176" width="492" height="492" rx="20" fill="#FFFFFF" stroke="#E4E4E7" stroke-width="2"/>

      <rect x="44" y="694" width="592" height="86" rx="16" fill="#FEF3C7" stroke="#FCD34D" stroke-width="1.5"/>
      <text x="${cardW / 2}" y="724" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif"
        font-size="13" font-weight="700" fill="#92400E" letter-spacing="1.5">
        TOTAL PEMBAYARAN
      </text>
      <text x="${cardW / 2}" y="762" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif"
        font-size="32" font-weight="800" fill="#18181B">
        ${amountLabel}
      </text>

      <text x="${cardW / 2}" y="818" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif"
        font-size="13" fill="#71717A">
        Mendukung GoPay • OVO • DANA • ShopeePay • LinkAja • m-Banking
      </text>
    </svg>
  `);

  const buffer = await sharp(cardSvg)
    .composite([
      {
        input: qrVisualBuffer,
        left: Math.round((cardW - qrBoxSize) / 2),
        top: 192,
      },
    ])
    .png()
    .toBuffer();

  return { buffer, isDynamic };
}

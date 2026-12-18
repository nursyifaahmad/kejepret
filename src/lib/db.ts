import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { hashPassword, generateAccessToken, generateOrderCode, normalizeWhatsApp } from "./auth";
import { ensureDataDirs, getDbPath } from "./paths";
import { sanitizeBundles, slugify } from "./pricing";
import type {
  AlbumAssetRecord,
  AlbumRecord,
  AlbumSourceType,
  AppSettings,
  BundleRule,
  HourBucket,
  OrderItemRecord,
  OrderRecord,
  OrderStatus,
  PaymentMethod,
  PublicBrandSettings,
  QrisMode,
  WatermarkPattern,
} from "./types";

const globalForDb = globalThis as unknown as {
  __kejepretDb?: DatabaseSync;
};

function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS albums (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      immich_album_id TEXT NOT NULL,
      source_type TEXT NOT NULL DEFAULT 'share_link',
      immich_share_key TEXT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      event_date TEXT,
      cover_asset_id TEXT,
      price_per_photo INTEGER NOT NULL DEFAULT 5000,
      bundles_json TEXT NOT NULL DEFAULT '[]',
      all_album_price INTEGER,
      is_published INTEGER NOT NULL DEFAULT 1,
      asset_count INTEGER NOT NULL DEFAULT 0,
      last_synced_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS album_assets (
      id TEXT PRIMARY KEY,
      album_id TEXT NOT NULL,
      immich_asset_id TEXT NOT NULL,
      file_created_at TEXT,
      captured_hour INTEGER,
      aspect_ratio REAL NOT NULL DEFAULT 1.5,
      thumbhash TEXT,
      photo_number INTEGER NOT NULL,
      sort_order INTEGER NOT NULL,
      UNIQUE(album_id, immich_asset_id),
      FOREIGN KEY (album_id) REFERENCES albums(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_code TEXT NOT NULL UNIQUE,
      access_token TEXT NOT NULL,
      buyer_name TEXT NOT NULL,
      buyer_whatsapp TEXT NOT NULL,
      buyer_note TEXT NOT NULL DEFAULT '',
      subtotal INTEGER NOT NULL,
      discount_amount INTEGER NOT NULL DEFAULT 0,
      unique_code INTEGER NOT NULL DEFAULT 0,
      total_amount INTEGER NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'qris',
      status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
      payment_proof_path TEXT,
      payment_sender_name TEXT,
      payment_method_note TEXT,
      payment_uploaded_at TEXT,
      verified_at TEXT,
      rejected_reason TEXT,
      download_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      album_id TEXT NOT NULL,
      immich_asset_id TEXT NOT NULL,
      photo_number INTEGER NOT NULL,
      unit_price INTEGER NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (album_id) REFERENCES albums(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_albums_published ON albums(is_published);
    CREATE INDEX IF NOT EXISTS idx_album_assets_album ON album_assets(album_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_album_assets_hour ON album_assets(album_id, captured_hour);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, created_at);
    CREATE INDEX IF NOT EXISTS idx_orders_code ON orders(order_code);
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
  `);

  // Safe additive migration for existing SQLite databases created before payment_method existed
  const orderCols = db.prepare("PRAGMA table_info(orders)").all() as Array<{ name: string }>;
  if (!orderCols.some((c) => c.name === "payment_method")) {
    db.exec(`ALTER TABLE orders ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'qris'`);
  }

  seedDefaultSettings(db);
}

const DEFAULT_ADMIN_WHATSAPP = "6285179981104";

function seedDefaultSettings(db: DatabaseSync): void {
  const now = new Date().toISOString();
  const initialAdminPassword = process.env.ADMIN_PASSWORD?.trim() || "admin123";
  const defaults: Record<string, string> = {
    brand_name: "Kejepret",
    brand_tagline: "Tebus Momen Terbaikmu dalam Resolusi Penuh",
    admin_whatsapp: DEFAULT_ADMIN_WHATSAPP,
    public_base_url: process.env.PUBLIC_BASE_URL?.trim() || "http://localhost:3000",
    immich_base_url: (
      process.env.IMMICH_BASE_URL?.trim() || "https://foto.ahmadnursyifa.my.id"
    ).replace(/\/+$/, ""),
    immich_api_key: process.env.IMMICH_API_KEY?.trim() || "",
    admin_password_hash: hashPassword(initialAdminPassword),
    watermark_text: "KEJEPRET • PREVIEW",
    watermark_opacity: "32",
    watermark_pattern: "diagonal",
    watermark_logo_path: "",
    watermark_version: "1",
    qris_image_path: "",
    qris_raw_payload: "",
    qris_mode: "static",
    qris_merchant_name: "Kejepret Photography",
    qris_unique_code_enabled: "true",
    default_price_per_photo: "5000",
    payment_instructions:
      "Scan QRIS di atas melalui aplikasi m-Banking atau e-Wallet (GoPay, OVO, DANA, ShopeePay, SeaBank, BCA, BRI, Mandiri), pastikan nominal sesuai, lalu upload screenshot bukti transfer di bawah.",
    cash_enabled: "true",
    cash_instructions:
      "Segera lakukan pembayaran cash/tunai secara langsung kepada admin/fotografer dan tunjukkan Kode Pesanan di atas agar bisa mengunduh foto dalam resolusi tinggi tanpa watermark.",
    telegram_enabled:
      process.env.TELEGRAM_BOT_TOKEN?.trim() && process.env.TELEGRAM_CHAT_ID?.trim()
        ? "true"
        : "false",
    telegram_bot_token: process.env.TELEGRAM_BOT_TOKEN?.trim() || "",
    telegram_chat_id: process.env.TELEGRAM_CHAT_ID?.trim() || "",
  };

  const stmt = db.prepare(
    `INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)`
  );
  for (const [k, v] of Object.entries(defaults)) {
    stmt.run(k, v, now);
  }
}

export function getDb(): DatabaseSync {
  if (!globalForDb.__kejepretDb) {
    ensureDataDirs();
    const db = new DatabaseSync(getDbPath());
    initSchema(db);
    globalForDb.__kejepretDb = db;
  }
  return globalForDb.__kejepretDb;
}

export function checkDbHealth(): boolean {
  const db = getDb();
  const row = db.prepare("SELECT 1 as ok").get() as { ok?: number } | undefined;
  return row?.ok === 1;
}

// ============================================================================
// SETTINGS REPOSITORY
// ============================================================================

export function getRawSetting(key: string): string {
  const db = getDb();
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? "";
}

export function setSetting(key: string, value: string): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, value, now);
}

export function getAdminPasswordHash(): string {
  return getRawSetting("admin_password_hash");
}

export function setAdminPassword(newPassword: string): void {
  setSetting("admin_password_hash", hashPassword(newPassword));
}

export function getAppSettings(): AppSettings {
  const db = getDb();
  const rows = db.prepare("SELECT key, value FROM settings").all() as Array<{
    key: string;
    value: string;
  }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const opacity = Number(map.get("watermark_opacity") ?? "32");
  const version = Number(map.get("watermark_version") ?? "1");
  const defaultPrice = Number(map.get("default_price_per_photo") ?? "5000");
  const pattern = (map.get("watermark_pattern") || "diagonal") as WatermarkPattern;
  const qrisMode = (map.get("qris_mode") || "static") as QrisMode;

  return {
    brandName: map.get("brand_name") || "Kejepret",
    brandTagline:
      map.get("brand_tagline") || "Tebus Momen Terbaikmu dalam Resolusi Penuh",
    adminWhatsapp: map.get("admin_whatsapp") || DEFAULT_ADMIN_WHATSAPP,
    publicBaseUrl: (
      map.get("public_base_url") ||
      process.env.PUBLIC_BASE_URL ||
      "http://localhost:3000"
    ).replace(/\/+$/, ""),
    immichBaseUrl: (
      map.get("immich_base_url") ||
      process.env.IMMICH_BASE_URL ||
      "https://foto.ahmadnursyifa.my.id"
    ).replace(/\/+$/, ""),
    immichApiKey: map.get("immich_api_key") || "",
    watermarkText: map.get("watermark_text") || "KEJEPRET • PREVIEW",
    watermarkOpacity: Number.isFinite(opacity) ? Math.min(75, Math.max(10, opacity)) : 32,
    watermarkPattern:
      pattern === "diagonal" || pattern === "center_diagonal" || pattern === "grid"
        ? pattern
        : "diagonal",
    watermarkLogoPath: map.get("watermark_logo_path") || "",
    watermarkVersion: Number.isFinite(version) && version >= 1 ? Math.floor(version) : 1,
    qrisImagePath: map.get("qris_image_path") || "",
    qrisRawPayload: map.get("qris_raw_payload") || "",
    qrisMode: qrisMode === "dynamic" ? "dynamic" : "static",
    qrisMerchantName: map.get("qris_merchant_name") || "Kejepret Photography",
    qrisUniqueCodeEnabled: map.get("qris_unique_code_enabled") === "true",
    defaultPricePerPhoto: Number.isFinite(defaultPrice) ? Math.max(0, Math.round(defaultPrice)) : 5000,
    paymentInstructions:
      map.get("payment_instructions") ||
      "Scan QRIS di atas, bayar sesuai nominal, lalu upload bukti transfer.",
    cashEnabled: map.get("cash_enabled") !== "false",
    cashInstructions:
      map.get("cash_instructions") ||
      "Segera lakukan pembayaran cash/tunai secara langsung kepada admin/fotografer dan tunjukkan Kode Pesanan di atas agar bisa mengunduh foto dalam resolusi tinggi tanpa watermark.",
    telegramEnabled: map.get("telegram_enabled") === "true",
    telegramBotToken: map.get("telegram_bot_token") || "",
    telegramChatId: map.get("telegram_chat_id") || "",
  };
}

export function getPublicBrandSettings(): PublicBrandSettings {
  const s = getAppSettings();
  return {
    brandName: s.brandName,
    brandTagline: s.brandTagline,
    adminWhatsapp: s.adminWhatsapp,
    watermarkVersion: s.watermarkVersion,
    qrisMode: s.qrisMode,
    qrisMerchantName: s.qrisMerchantName,
    qrisConfigured: Boolean(s.qrisImagePath || s.qrisRawPayload),
    qrisUniqueCodeEnabled: s.qrisUniqueCodeEnabled,
    paymentInstructions: s.paymentInstructions,
    cashEnabled: s.cashEnabled,
    cashInstructions: s.cashInstructions,
  };
}

export function updateAppSettings(patch: Partial<AppSettings>): AppSettings {
  const current = getAppSettings();
  let watermarkChanged = false;

  const mappings: Array<[keyof AppSettings, string, (val: unknown) => string]> = [
    ["brandName", "brand_name", (v) => String(v).trim() || "Kejepret"],
    ["brandTagline", "brand_tagline", (v) => String(v).trim()],
    ["adminWhatsapp", "admin_whatsapp", (v) => (String(v).trim() ? normalizeWhatsApp(String(v)) : "")],
    ["publicBaseUrl", "public_base_url", (v) => String(v).trim().replace(/\/+$/, "")],
    ["immichBaseUrl", "immich_base_url", (v) => String(v).trim().replace(/\/+$/, "")],
    ["immichApiKey", "immich_api_key", (v) => String(v).trim()],
    ["watermarkText", "watermark_text", (v) => String(v).trim() || "PREVIEW"],
    ["watermarkOpacity", "watermark_opacity", (v) => String(Math.min(75, Math.max(10, Number(v) || 32)))],
    ["watermarkPattern", "watermark_pattern", (v) => String(v)],
    ["watermarkLogoPath", "watermark_logo_path", (v) => String(v).trim()],
    ["qrisImagePath", "qris_image_path", (v) => String(v).trim()],
    ["qrisRawPayload", "qris_raw_payload", (v) => String(v).trim()],
    ["qrisMode", "qris_mode", (v) => (v === "dynamic" ? "dynamic" : "static")],
    ["qrisMerchantName", "qris_merchant_name", (v) => String(v).trim() || "Kejepret"],
    ["qrisUniqueCodeEnabled", "qris_unique_code_enabled", (v) => (v ? "true" : "false")],
    ["defaultPricePerPhoto", "default_price_per_photo", (v) => String(Math.max(0, Math.round(Number(v) || 5000)))],
    ["paymentInstructions", "payment_instructions", (v) => String(v).trim()],
    ["cashEnabled", "cash_enabled", (v) => (v ? "true" : "false")],
    ["cashInstructions", "cash_instructions", (v) => String(v).trim()],
    ["telegramEnabled", "telegram_enabled", (v) => (v ? "true" : "false")],
    ["telegramBotToken", "telegram_bot_token", (v) => String(v).trim()],
    ["telegramChatId", "telegram_chat_id", (v) => String(v).trim()],
  ];

  for (const [prop, dbKey, serializer] of mappings) {
    if (patch[prop] !== undefined) {
      const nextVal = serializer(patch[prop]);
      if (
        (prop === "watermarkText" && nextVal !== current.watermarkText) ||
        (prop === "watermarkOpacity" && Number(nextVal) !== current.watermarkOpacity) ||
        (prop === "watermarkPattern" && nextVal !== current.watermarkPattern) ||
        (prop === "watermarkLogoPath" && nextVal !== current.watermarkLogoPath)
      ) {
        watermarkChanged = true;
      }
      setSetting(dbKey, nextVal);
    }
  }

  if (watermarkChanged) {
    setSetting("watermark_version", String(current.watermarkVersion + 1));
  }

  return getAppSettings();
}

// ============================================================================
// ALBUMS & ASSETS REPOSITORY
// ============================================================================

interface AlbumRow {
  id: string;
  slug: string;
  immich_album_id: string;
  source_type: string;
  immich_share_key: string | null;
  title: string;
  description: string;
  event_date: string | null;
  cover_asset_id: string | null;
  price_per_photo: number;
  bundles_json: string;
  all_album_price: number | null;
  is_published: number;
  asset_count: number;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapAlbumRow(row: AlbumRow): AlbumRecord {
  let bundles: BundleRule[] = [];
  try {
    bundles = sanitizeBundles(JSON.parse(row.bundles_json));
  } catch {
    bundles = [];
  }
  return {
    id: row.id,
    slug: row.slug,
    immichAlbumId: row.immich_album_id,
    sourceType: row.source_type === "api_key" ? "api_key" : "share_link",
    immichShareKey: row.immich_share_key,
    title: row.title,
    description: row.description,
    eventDate: row.event_date,
    coverAssetId: row.cover_asset_id,
    pricePerPhoto: row.price_per_photo,
    bundles,
    allAlbumPrice: row.all_album_price,
    isPublished: row.is_published === 1,
    assetCount: row.asset_count,
    lastSyncedAt: row.last_synced_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listAlbums(onlyPublished = false): AlbumRecord[] {
  const db = getDb();
  const rows = (
    onlyPublished
      ? db
          .prepare("SELECT * FROM albums WHERE is_published = 1 ORDER BY COALESCE(event_date, created_at) DESC")
          .all()
      : db
          .prepare("SELECT * FROM albums ORDER BY created_at DESC")
          .all()
  ) as unknown as AlbumRow[];
  return rows.map(mapAlbumRow);
}

export function getAlbumById(id: string): AlbumRecord | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM albums WHERE id = ?").get(id) as AlbumRow | undefined;
  return row ? mapAlbumRow(row) : null;
}

export function getAlbumBySlug(slug: string, onlyPublished = false): AlbumRecord | null {
  const db = getDb();
  const sql = onlyPublished
    ? "SELECT * FROM albums WHERE slug = ? AND is_published = 1"
    : "SELECT * FROM albums WHERE slug = ?";
  const row = db.prepare(sql).get(slug) as AlbumRow | undefined;
  return row ? mapAlbumRow(row) : null;
}

export function findUniqueAlbumSlug(baseTitle: string, excludeAlbumId?: string): string {
  const db = getDb();
  const base = slugify(baseTitle);
  let candidate = base;
  let counter = 2;
  while (true) {
    const existing = db
      .prepare("SELECT id FROM albums WHERE slug = ?")
      .get(candidate) as { id: string } | undefined;
    if (!existing || (excludeAlbumId && existing.id === excludeAlbumId)) {
      return candidate;
    }
    candidate = `${base}-${counter}`;
    counter += 1;
  }
}

export function createAlbum(input: {
  immichAlbumId: string;
  sourceType: AlbumSourceType;
  immichShareKey?: string | null;
  title: string;
  slug?: string;
  description?: string;
  eventDate?: string | null;
  coverAssetId?: string | null;
  pricePerPhoto: number;
  bundles?: BundleRule[];
  allAlbumPrice?: number | null;
  isPublished?: boolean;
}): AlbumRecord {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const slug = findUniqueAlbumSlug(input.slug?.trim() || input.title);
  const bundles = sanitizeBundles(input.bundles);

  db.prepare(
    `INSERT INTO albums (
      id, slug, immich_album_id, source_type, immich_share_key, title, description,
      event_date, cover_asset_id, price_per_photo, bundles_json, all_album_price,
      is_published, asset_count, last_synced_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)`
  ).run(
    id,
    slug,
    input.immichAlbumId,
    input.sourceType,
    input.immichShareKey ?? null,
    input.title.trim(),
    (input.description ?? "").trim(),
    input.eventDate ?? null,
    input.coverAssetId ?? null,
    Math.max(0, Math.round(input.pricePerPhoto)),
    JSON.stringify(bundles),
    input.allAlbumPrice !== undefined && input.allAlbumPrice !== null
      ? Math.max(0, Math.round(input.allAlbumPrice))
      : null,
    input.isPublished === false ? 0 : 1,
    now,
    now
  );

  return getAlbumById(id)!;
}

export function updateAlbum(
  id: string,
  patch: Partial<{
    title: string;
    slug: string;
    description: string;
    eventDate: string | null;
    coverAssetId: string | null;
    pricePerPhoto: number;
    bundles: BundleRule[];
    allAlbumPrice: number | null;
    isPublished: boolean;
    sourceType: AlbumSourceType;
    immichShareKey: string | null;
  }>
): AlbumRecord | null {
  const existing = getAlbumById(id);
  if (!existing) return null;

  const db = getDb();
  const now = new Date().toISOString();
  const nextTitle = patch.title !== undefined ? patch.title.trim() || existing.title : existing.title;
  const nextSlug =
    patch.slug !== undefined && patch.slug.trim() && patch.slug.trim() !== existing.slug
      ? findUniqueAlbumSlug(patch.slug.trim(), id)
      : existing.slug;
  const nextBundles =
    patch.bundles !== undefined ? sanitizeBundles(patch.bundles) : existing.bundles;

  db.prepare(
    `UPDATE albums SET
      title = ?, slug = ?, description = ?, event_date = ?, cover_asset_id = ?,
      price_per_photo = ?, bundles_json = ?, all_album_price = ?, is_published = ?,
      source_type = ?, immich_share_key = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    nextTitle,
    nextSlug,
    patch.description !== undefined ? patch.description.trim() : existing.description,
    patch.eventDate !== undefined ? patch.eventDate : existing.eventDate,
    patch.coverAssetId !== undefined ? patch.coverAssetId : existing.coverAssetId,
    patch.pricePerPhoto !== undefined
      ? Math.max(0, Math.round(patch.pricePerPhoto))
      : existing.pricePerPhoto,
    JSON.stringify(nextBundles),
    patch.allAlbumPrice !== undefined
      ? patch.allAlbumPrice !== null
        ? Math.max(0, Math.round(patch.allAlbumPrice))
        : null
      : existing.allAlbumPrice,
    patch.isPublished !== undefined ? (patch.isPublished ? 1 : 0) : existing.isPublished ? 1 : 0,
    patch.sourceType ?? existing.sourceType,
    patch.immichShareKey !== undefined ? patch.immichShareKey : existing.immichShareKey,
    now,
    id
  );

  return getAlbumById(id);
}

export function deleteAlbum(id: string): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM albums WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}

export function replaceAlbumAssets(
  albumId: string,
  assets: Array<{
    immichAssetId: string;
    fileCreatedAt: string | null;
    capturedHour: number | null;
    aspectRatio: number;
    thumbhash: string | null;
  }>,
  coverAssetId?: string | null
): number {
  const db = getDb();
  const now = new Date().toISOString();

  db.exec("BEGIN IMMEDIATE");
  try {
    // Preserve stable photo_number for previously synced assets so existing orders stay consistent!
    const existingRows = db
      .prepare("SELECT immich_asset_id, photo_number FROM album_assets WHERE album_id = ?")
      .all(albumId) as Array<{ immich_asset_id: string; photo_number: number }>;

    const existingMap = new Map<string, number>();
    let maxNumber = 0;
    for (const r of existingRows) {
      existingMap.set(r.immich_asset_id, r.photo_number);
      if (r.photo_number > maxNumber) maxNumber = r.photo_number;
    }

    db.prepare("DELETE FROM album_assets WHERE album_id = ?").run(albumId);

    const insertStmt = db.prepare(
      `INSERT INTO album_assets (
        id, album_id, immich_asset_id, file_created_at, captured_hour,
        aspect_ratio, thumbhash, photo_number, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    let sortOrder = 1;
    for (const asset of assets) {
      let photoNumber = existingMap.get(asset.immichAssetId);
      if (!photoNumber) {
        maxNumber += 1;
        photoNumber = maxNumber;
      }
      insertStmt.run(
        crypto.randomUUID(),
        albumId,
        asset.immichAssetId,
        asset.fileCreatedAt,
        asset.capturedHour,
        Number.isFinite(asset.aspectRatio) && asset.aspectRatio > 0.2 && asset.aspectRatio < 5
          ? asset.aspectRatio
          : 1.5,
        asset.thumbhash,
        photoNumber,
        sortOrder
      );
      sortOrder += 1;
    }

    const effectiveCover =
      coverAssetId || assets[0]?.immichAssetId || null;

    db.prepare(
      `UPDATE albums
       SET asset_count = ?, cover_asset_id = COALESCE(?, cover_asset_id), last_synced_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(assets.length, effectiveCover, now, now, albumId);

    db.exec("COMMIT");
    return assets.length;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

interface AlbumAssetRow {
  id: string;
  album_id: string;
  immich_asset_id: string;
  file_created_at: string | null;
  captured_hour: number | null;
  aspect_ratio: number;
  thumbhash: string | null;
  photo_number: number;
  sort_order: number;
}

function mapAssetRow(r: AlbumAssetRow): AlbumAssetRecord {
  return {
    id: r.id,
    albumId: r.album_id,
    immichAssetId: r.immich_asset_id,
    fileCreatedAt: r.file_created_at,
    capturedHour: r.captured_hour,
    aspectRatio: r.aspect_ratio,
    thumbhash: r.thumbhash,
    photoNumber: r.photo_number,
    sortOrder: r.sort_order,
  };
}

export function getAlbumAsset(albumId: string, immichAssetId: string): AlbumAssetRecord | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM album_assets WHERE album_id = ? AND immich_asset_id = ?")
    .get(albumId, immichAssetId) as AlbumAssetRow | undefined;
  return row ? mapAssetRow(row) : null;
}

export function getAlbumHourBuckets(albumId: string): HourBucket[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT captured_hour, COUNT(*) as cnt
       FROM album_assets
       WHERE album_id = ? AND captured_hour IS NOT NULL
       GROUP BY captured_hour
       ORDER BY captured_hour ASC`
    )
    .all(albumId) as Array<{ captured_hour: number; cnt: number }>;

  return rows.map((r) => {
    const start = String(r.captured_hour).padStart(2, "0");
    const end = String((r.captured_hour + 1) % 24).padStart(2, "0");
    return {
      hour: r.captured_hour,
      label: `${start}:00 - ${end}:00`,
      count: Number(r.cnt),
    };
  });
}

export function queryAlbumAssets(params: {
  albumId: string;
  hour?: number | null;
  sort?: "asc" | "desc";
  photoNumber?: number | null;
  page?: number;
  limit?: number;
}): { items: AlbumAssetRecord[]; total: number; page: number; totalPages: number } {
  const db = getDb();
  const whereParts = ["album_id = ?"];
  const args: Array<string | number> = [params.albumId];

  if (params.hour !== undefined && params.hour !== null && Number.isInteger(params.hour)) {
    whereParts.push("captured_hour = ?");
    args.push(params.hour);
  }

  if (
    params.photoNumber !== undefined &&
    params.photoNumber !== null &&
    Number.isInteger(params.photoNumber)
  ) {
    whereParts.push("photo_number = ?");
    args.push(params.photoNumber);
  }

  const whereSql = whereParts.join(" AND ");
  const countRow = db
    .prepare(`SELECT COUNT(*) as total FROM album_assets WHERE ${whereSql}`)
    .get(...args) as { total: number };
  const total = Number(countRow?.total ?? 0);

  const limit = Math.min(200, Math.max(1, params.limit ?? 60));
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(totalPages, Math.max(1, params.page ?? 1));
  const offset = (page - 1) * limit;
  const orderDir = params.sort === "desc" ? "DESC" : "ASC";

  const rows = db
    .prepare(
      `SELECT * FROM album_assets
       WHERE ${whereSql}
       ORDER BY sort_order ${orderDir}
       LIMIT ? OFFSET ?`
    )
    .all(...args, limit, offset) as unknown as AlbumAssetRow[];

  return {
    items: rows.map(mapAssetRow),
    total,
    page,
    totalPages,
  };
}

// ============================================================================
// ORDERS REPOSITORY
// ============================================================================

interface OrderRow {
  id: string;
  order_code: string;
  access_token: string;
  buyer_name: string;
  buyer_whatsapp: string;
  buyer_note: string;
  subtotal: number;
  discount_amount: number;
  unique_code: number;
  total_amount: number;
  payment_method: string | null;
  status: string;
  payment_proof_path: string | null;
  payment_sender_name: string | null;
  payment_method_note: string | null;
  payment_uploaded_at: string | null;
  verified_at: string | null;
  rejected_reason: string | null;
  download_count: number;
  created_at: string;
  updated_at: string;
}

interface OrderItemJoinedRow {
  id: string;
  order_id: string;
  album_id: string;
  immich_asset_id: string;
  photo_number: number;
  unit_price: number;
  album_title?: string;
  album_slug?: string;
}

function loadOrderItems(orderId: string): OrderItemRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT oi.*, a.title as album_title, a.slug as album_slug
       FROM order_items oi
       LEFT JOIN albums a ON a.id = oi.album_id
       WHERE oi.order_id = ?
       ORDER BY oi.album_id ASC, oi.photo_number ASC`
    )
    .all(orderId) as unknown as OrderItemJoinedRow[];

  return rows.map((r) => ({
    id: r.id,
    orderId: r.order_id,
    albumId: r.album_id,
    albumTitle: r.album_title || "Album",
    albumSlug: r.album_slug || "",
    immichAssetId: r.immich_asset_id,
    photoNumber: r.photo_number,
    unitPrice: r.unit_price,
  }));
}

function mapOrderRow(row: OrderRow): OrderRecord {
  return {
    id: row.id,
    orderCode: row.order_code,
    accessToken: row.access_token,
    buyerName: row.buyer_name,
    buyerWhatsapp: row.buyer_whatsapp,
    buyerNote: row.buyer_note,
    subtotal: row.subtotal,
    discountAmount: row.discount_amount,
    uniqueCode: row.unique_code,
    totalAmount: row.total_amount,
    paymentMethod: row.payment_method === "cash" ? "cash" : "qris",
    status: row.status as OrderStatus,
    paymentProofPath: row.payment_proof_path,
    paymentSenderName: row.payment_sender_name,
    paymentMethodNote: row.payment_method_note,
    paymentUploadedAt: row.payment_uploaded_at,
    verifiedAt: row.verified_at,
    rejectedReason: row.rejected_reason,
    downloadCount: row.download_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: loadOrderItems(row.id),
  };
}

function pickUniquePaymentCode(db: DatabaseSync, baseTotal: number): number {
  const activeRows = db
    .prepare(
      `SELECT unique_code FROM orders
       WHERE status IN ('PENDING_PAYMENT', 'WAITING_VERIFICATION')
         AND (subtotal - discount_amount) = ?`
    )
    .all(baseTotal) as Array<{ unique_code: number }>;
  const used = new Set(activeRows.map((r) => r.unique_code));

  for (let attempt = 0; attempt < 40; attempt++) {
    const code = 101 + crypto.randomInt(899); // 101..999
    if (!used.has(code)) return code;
  }
  return 101 + crypto.randomInt(899);
}

export function createOrder(input: {
  buyerName: string;
  buyerWhatsapp: string;
  buyerNote?: string;
  subtotal: number;
  discountAmount: number;
  useUniqueCode: boolean;
  paymentMethod?: PaymentMethod;
  items: Array<{
    albumId: string;
    immichAssetId: string;
    photoNumber: number;
    unitPrice: number;
  }>;
}): OrderRecord {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const accessToken = generateAccessToken();
  const normalizedWa = normalizeWhatsApp(input.buyerWhatsapp);
  const paymentMethod: PaymentMethod = input.paymentMethod === "cash" ? "cash" : "qris";

  db.exec("BEGIN IMMEDIATE");
  try {
    let orderCode = generateOrderCode();
    for (let i = 0; i < 10; i++) {
      const clash = db
        .prepare("SELECT id FROM orders WHERE order_code = ?")
        .get(orderCode);
      if (!clash) break;
      orderCode = generateOrderCode();
    }

    const baseNet = Math.max(0, Math.round(input.subtotal - input.discountAmount));
    // Cash payments stay round rupiah without 3-digit unique transfer code
    const uniqueCode =
      paymentMethod === "qris" && input.useUniqueCode && baseNet > 0
        ? pickUniquePaymentCode(db, baseNet)
        : 0;
    const totalAmount = baseNet + uniqueCode;
    const initialStatus: OrderStatus =
      paymentMethod === "cash" ? "WAITING_VERIFICATION" : "PENDING_PAYMENT";
    const initialUploadedAt = paymentMethod === "cash" ? now : null;

    db.prepare(
      `INSERT INTO orders (
        id, order_code, access_token, buyer_name, buyer_whatsapp, buyer_note,
        subtotal, discount_amount, unique_code, total_amount, payment_method, status,
        payment_uploaded_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      orderCode,
      accessToken,
      input.buyerName.trim(),
      normalizedWa,
      (input.buyerNote ?? "").trim(),
      Math.round(input.subtotal),
      Math.round(input.discountAmount),
      uniqueCode,
      totalAmount,
      paymentMethod,
      initialStatus,
      initialUploadedAt,
      now,
      now
    );

    const itemStmt = db.prepare(
      `INSERT INTO order_items (
        id, order_id, album_id, immich_asset_id, photo_number, unit_price
      ) VALUES (?, ?, ?, ?, ?, ?)`
    );

    for (const item of input.items) {
      itemStmt.run(
        crypto.randomUUID(),
        id,
        item.albumId,
        item.immichAssetId,
        item.photoNumber,
        Math.round(item.unitPrice)
      );
    }

    db.exec("COMMIT");
    return getOrderById(id)!;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function getOrderById(id: string): OrderRecord | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM orders WHERE id = ?").get(id) as OrderRow | undefined;
  return row ? mapOrderRow(row) : null;
}

export function getOrderByCode(code: string): OrderRecord | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM orders WHERE UPPER(order_code) = UPPER(?)")
    .get(code.trim()) as OrderRow | undefined;
  return row ? mapOrderRow(row) : null;
}

export function listOrders(params?: {
  status?: OrderStatus | "ALL";
  albumId?: string;
  search?: string;
  limit?: number;
}): OrderRecord[] {
  const db = getDb();
  const where: string[] = [];
  const args: Array<string | number> = [];

  if (params?.status && params.status !== "ALL") {
    where.push("status = ?");
    args.push(params.status);
  }
  if (params?.albumId?.trim()) {
    where.push(
      "EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = orders.id AND oi.album_id = ?)"
    );
    args.push(params.albumId.trim());
  }
  if (params?.search?.trim()) {
    const q = `%${params.search.trim()}%`;
    where.push(
      `(order_code LIKE ? OR buyer_name LIKE ? OR buyer_whatsapp LIKE ? OR EXISTS (
        SELECT 1 FROM order_items oi
        LEFT JOIN albums a ON a.id = oi.album_id
        WHERE oi.order_id = orders.id AND a.title LIKE ?
      ))`
    );
    args.push(q, q, q, q);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const limit = Math.min(200, Math.max(1, params?.limit ?? 100));

  const rows = db
    .prepare(
      `SELECT * FROM orders ${whereSql}
       ORDER BY
         CASE status
           WHEN 'WAITING_VERIFICATION' THEN 0
           WHEN 'PENDING_PAYMENT' THEN 1
           WHEN 'REJECTED' THEN 2
           ELSE 3
         END ASC,
         created_at DESC
       LIMIT ?`
    )
    .all(...args, limit) as unknown as OrderRow[];

  return rows.map(mapOrderRow);
}

export function attachPaymentProof(params: {
  orderId: string;
  proofFilename: string;
  senderName?: string;
  methodNote?: string;
}): OrderRecord | null {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE orders SET
      payment_proof_path = ?,
      payment_sender_name = ?,
      payment_method_note = ?,
      payment_uploaded_at = ?,
      status = 'WAITING_VERIFICATION',
      rejected_reason = NULL,
      updated_at = ?
     WHERE id = ? AND status IN ('PENDING_PAYMENT', 'REJECTED', 'WAITING_VERIFICATION')`
  ).run(
    params.proofFilename,
    params.senderName?.trim() || null,
    params.methodNote?.trim() || null,
    now,
    now,
    params.orderId
  );
  return getOrderById(params.orderId);
}

export function verifyOrderPayment(orderId: string): OrderRecord | null {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE orders SET
      status = 'VERIFIED',
      verified_at = ?,
      rejected_reason = NULL,
      updated_at = ?
     WHERE id = ?`
  ).run(now, now, orderId);
  return getOrderById(orderId);
}

export function rejectOrderPayment(orderId: string, reason: string): OrderRecord | null {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE orders SET
      status = 'REJECTED',
      rejected_reason = ?,
      updated_at = ?
     WHERE id = ?`
  ).run(reason.trim() || "Bukti pembayaran belum sesuai. Silakan upload ulang.", now, orderId);
  return getOrderById(orderId);
}

export function incrementOrderDownloadCount(orderId: string): void {
  const db = getDb();
  db.prepare("UPDATE orders SET download_count = download_count + 1 WHERE id = ?").run(orderId);
}

export function deleteOrder(orderId: string): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM orders WHERE id = ?").run(orderId);
  return Number(res.changes) > 0;
}

export function getAdminStats(): {
  waitingVerification: number;
  pendingPayment: number;
  verifiedOrders: number;
  totalOrders: number;
  verifiedRevenue: number;
  totalPhotosSold: number;
  publishedAlbums: number;
  totalAlbums: number;
} {
  const db = getDb();
  const orderAgg = db
    .prepare(
      `SELECT
        SUM(CASE WHEN status = 'WAITING_VERIFICATION' THEN 1 ELSE 0 END) as waiting_verif,
        SUM(CASE WHEN status = 'PENDING_PAYMENT' THEN 1 ELSE 0 END) as pending_pay,
        SUM(CASE WHEN status = 'VERIFIED' THEN 1 ELSE 0 END) as verified_cnt,
        COUNT(*) as total_orders,
        COALESCE(SUM(CASE WHEN status = 'VERIFIED' THEN total_amount ELSE 0 END), 0) as revenue
       FROM orders`
    )
    .get() as {
    waiting_verif: number | null;
    pending_pay: number | null;
    verified_cnt: number | null;
    total_orders: number | null;
    revenue: number | null;
  };

  const photoAgg = db
    .prepare(
      `SELECT COUNT(*) as cnt
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       WHERE o.status = 'VERIFIED'`
    )
    .get() as { cnt: number | null };

  const albumAgg = db
    .prepare(
      `SELECT
        SUM(CASE WHEN is_published = 1 THEN 1 ELSE 0 END) as pub_cnt,
        COUNT(*) as total_cnt
       FROM albums`
    )
    .get() as { pub_cnt: number | null; total_cnt: number | null };

  return {
    waitingVerification: Number(orderAgg?.waiting_verif ?? 0),
    pendingPayment: Number(orderAgg?.pending_pay ?? 0),
    verifiedOrders: Number(orderAgg?.verified_cnt ?? 0),
    totalOrders: Number(orderAgg?.total_orders ?? 0),
    verifiedRevenue: Number(orderAgg?.revenue ?? 0),
    totalPhotosSold: Number(photoAgg?.cnt ?? 0),
    publishedAlbums: Number(albumAgg?.pub_cnt ?? 0),
    totalAlbums: Number(albumAgg?.total_cnt ?? 0),
  };
}

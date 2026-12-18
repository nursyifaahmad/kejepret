export type AlbumSourceType = "api_key" | "share_link";

export type OrderStatus =
  | "PENDING_PAYMENT"
  | "WAITING_VERIFICATION"
  | "VERIFIED"
  | "REJECTED";

export type WatermarkPattern = "diagonal" | "center_diagonal" | "grid";

export type QrisMode = "static" | "dynamic";

export type PaymentMethod = "qris" | "cash";

export interface BundleRule {
  qty: number;
  totalPrice: number;
  label?: string;
}

export interface AlbumRecord {
  id: string;
  slug: string;
  immichAlbumId: string;
  sourceType: AlbumSourceType;
  immichShareKey: string | null;
  title: string;
  description: string;
  eventDate: string | null;
  coverAssetId: string | null;
  pricePerPhoto: number;
  bundles: BundleRule[];
  allAlbumPrice: number | null;
  isPublished: boolean;
  assetCount: number;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicAlbumSummary {
  id: string;
  slug: string;
  title: string;
  description: string;
  eventDate: string | null;
  coverAssetId: string | null;
  pricePerPhoto: number;
  bundles: BundleRule[];
  allAlbumPrice: number | null;
  assetCount: number;
  watermarkVersion: number;
}

export interface AlbumAssetRecord {
  id: string;
  albumId: string;
  immichAssetId: string;
  fileCreatedAt: string | null;
  capturedHour: number | null;
  aspectRatio: number;
  thumbhash: string | null;
  photoNumber: number;
  sortOrder: number;
}

export interface HourBucket {
  hour: number;
  label: string;
  count: number;
}

export interface OrderItemRecord {
  id: string;
  orderId: string;
  albumId: string;
  albumTitle?: string;
  albumSlug?: string;
  immichAssetId: string;
  photoNumber: number;
  unitPrice: number;
}

export interface OrderRecord {
  id: string;
  orderCode: string;
  accessToken: string;
  buyerName: string;
  buyerWhatsapp: string;
  buyerNote: string;
  subtotal: number;
  discountAmount: number;
  uniqueCode: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  paymentProofPath: string | null;
  paymentSenderName: string | null;
  paymentMethodNote: string | null;
  paymentUploadedAt: string | null;
  verifiedAt: string | null;
  rejectedReason: string | null;
  downloadCount: number;
  createdAt: string;
  updatedAt: string;
  items: OrderItemRecord[];
}

export interface AppSettings {
  brandName: string;
  brandTagline: string;
  adminWhatsapp: string;
  publicBaseUrl: string;
  immichBaseUrl: string;
  immichApiKey: string;
  watermarkText: string;
  watermarkOpacity: number;
  watermarkPattern: WatermarkPattern;
  watermarkLogoPath: string;
  watermarkVersion: number;
  qrisImagePath: string;
  qrisRawPayload: string;
  qrisMode: QrisMode;
  qrisMerchantName: string;
  qrisUniqueCodeEnabled: boolean;
  defaultPricePerPhoto: number;
  paymentInstructions: string;
  cashEnabled: boolean;
  cashInstructions: string;
  telegramEnabled: boolean;
  telegramBotToken: string;
  telegramChatId: string;
}

export interface PublicBrandSettings {
  brandName: string;
  brandTagline: string;
  adminWhatsapp: string;
  watermarkVersion: number;
  qrisMode: QrisMode;
  qrisMerchantName: string;
  qrisConfigured: boolean;
  qrisUniqueCodeEnabled: boolean;
  paymentInstructions: string;
  cashEnabled: boolean;
  cashInstructions: string;
}

export interface CartItem {
  albumId: string;
  albumSlug: string;
  albumTitle: string;
  immichAssetId: string;
  photoNumber: number;
  aspectRatio: number;
  pricePerPhoto: number;
  bundles: BundleRule[];
  allAlbumPrice: number | null;
  totalAlbumAssets: number;
  watermarkVersion: number;
}

export interface BundleNudge {
  needMore: number;
  targetQty: number;
  targetPrice: number;
  potentialSavings: number;
  isAllAlbum?: boolean;
}

export interface AlbumPricingResult {
  count: number;
  unitPrice: number;
  regularSubtotal: number;
  finalTotal: number;
  discountAmount: number;
  appliedSummary: string;
  nudge: BundleNudge | null;
}

export interface SavedOrderRef {
  orderCode: string;
  accessToken: string;
  buyerName: string;
  totalAmount: number;
  createdAt: string;
}

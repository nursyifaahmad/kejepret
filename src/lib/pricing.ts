import type { AlbumPricingResult, BundleNudge, BundleRule } from "./types";

export function sanitizeBundles(bundles: BundleRule[] | undefined | null): BundleRule[] {
  if (!Array.isArray(bundles)) return [];
  return bundles
    .filter(
      (b) =>
        b &&
        Number.isInteger(b.qty) &&
        b.qty >= 2 &&
        typeof b.totalPrice === "number" &&
        Number.isFinite(b.totalPrice) &&
        b.totalPrice >= 0
    )
    .map((b) => ({
      qty: Math.floor(b.qty),
      totalPrice: Math.round(b.totalPrice),
      label: b.label?.trim() || undefined,
    }))
    .sort((a, b) => a.qty - b.qty);
}

export function calculateAlbumPricing(
  count: number,
  unitPrice: number,
  rawBundles: BundleRule[] = [],
  totalAlbumAssets = 0,
  allAlbumPrice: number | null = null
): AlbumPricingResult {
  const safeCount = Math.max(0, Math.floor(count));
  const safeUnit = Math.max(0, Math.round(unitPrice));
  const regularSubtotal = safeCount * safeUnit;

  if (safeCount === 0) {
    return {
      count: 0,
      unitPrice: safeUnit,
      regularSubtotal: 0,
      finalTotal: 0,
      discountAmount: 0,
      appliedSummary: "Belum ada foto dipilih",
      nudge: null,
    };
  }

  const bundles = sanitizeBundles(rawBundles);

  // Dynamic programming to find minimum cost for exact `safeCount` items
  const dp = new Array<number>(safeCount + 1).fill(Infinity);
  const choice = new Array<number>(safeCount + 1).fill(0); // 0 = single unit, >0 = bundle index + 1
  dp[0] = 0;

  for (let i = 1; i <= safeCount; i++) {
    // Option 1: add single unit
    if (dp[i - 1] + safeUnit < dp[i]) {
      dp[i] = dp[i - 1] + safeUnit;
      choice[i] = 0;
    }

    // Option 2: apply each bundle
    for (let bIdx = 0; bIdx < bundles.length; bIdx++) {
      const bundle = bundles[bIdx];
      if (i >= bundle.qty && dp[i - bundle.qty] + bundle.totalPrice < dp[i]) {
        dp[i] = dp[i - bundle.qty] + bundle.totalPrice;
        choice[i] = bIdx + 1;
      }
    }
  }

  let finalTotal = dp[safeCount];
  let appliedSummary = `${safeCount}× Foto Satuan`;

  // Reconstruct bundle counts if discounted
  const bundleCounts = new Map<number, number>();
  let singles = 0;
  let rem = safeCount;
  while (rem > 0) {
    const c = choice[rem];
    if (c === 0) {
      singles += 1;
      rem -= 1;
    } else {
      const bIdx = c - 1;
      bundleCounts.set(bIdx, (bundleCounts.get(bIdx) ?? 0) + 1);
      rem -= bundles[bIdx].qty;
    }
  }

  if (bundleCounts.size > 0) {
    const parts: string[] = [];
    for (const [bIdx, times] of Array.from(bundleCounts.entries()).sort((a, b) => b[0] - a[0])) {
      const b = bundles[bIdx];
      const name = b.label || `Paket ${b.qty} Foto`;
      parts.push(`${times}× ${name}`);
    }
    if (singles > 0) {
      parts.push(`${singles}× Satuan`);
    }
    appliedSummary = parts.join(" + ");
  }

  // Option 3: Borong Semua Foto 1 Album
  if (
    allAlbumPrice !== null &&
    allAlbumPrice >= 0 &&
    totalAlbumAssets > 0 &&
    safeCount >= totalAlbumAssets &&
    allAlbumPrice < finalTotal
  ) {
    finalTotal = Math.round(allAlbumPrice);
    appliedSummary = `Paket Borong Semua (${totalAlbumAssets} Foto)`;
  }

  const discountAmount = Math.max(0, regularSubtotal - finalTotal);

  // Calculate smart upsell nudge (check if adding 1..3 photos hits a better bundle!)
  let nudge: BundleNudge | null = null;
  const effectiveSingles = singles > 0 ? singles : safeCount;
  for (const b of bundles) {
    if (b.qty > safeCount && b.qty - safeCount <= 3) {
      const potentialSavings = b.qty * safeUnit - b.totalPrice;
      if (potentialSavings > discountAmount) {
        nudge = {
          needMore: b.qty - safeCount,
          targetQty: b.qty,
          targetPrice: b.totalPrice,
          potentialSavings,
        };
        break;
      }
    } else if (effectiveSingles > 0 && b.qty > effectiveSingles && b.qty - effectiveSingles <= 2) {
      const targetQty = safeCount + (b.qty - effectiveSingles);
      const potentialSavings = b.qty * safeUnit - b.totalPrice;
      if (potentialSavings > 0) {
        nudge = {
          needMore: b.qty - effectiveSingles,
          targetQty,
          targetPrice: b.totalPrice,
          potentialSavings,
        };
        break;
      }
    }
  }

  return {
    count: safeCount,
    unitPrice: safeUnit,
    regularSubtotal,
    finalTotal,
    discountAmount,
    appliedSummary,
    nudge,
  };
}

export function formatRupiah(amount: number): string {
  const safe = Math.round(Number.isFinite(amount) ? amount : 0);
  const formatted = Math.abs(safe)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${safe < 0 ? "-" : ""}Rp ${formatted}`;
}

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return base || "album";
}

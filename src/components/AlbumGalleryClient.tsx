"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownUp,
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Images,
  Loader2,
  Search,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { formatRupiah } from "@/lib/pricing";
import { decodeThumbhashToDataUrl } from "@/lib/thumbhash";
import type { AlbumAssetRecord, HourBucket, PublicAlbumSummary } from "@/lib/types";
import { PhotoLightbox } from "./PhotoLightbox";

interface AlbumGalleryClientProps {
  album: PublicAlbumSummary;
  hours: HourBucket[];
  initialAssets: AlbumAssetRecord[];
  initialTotal: number;
  initialTotalPages: number;
}

function PhotoTile({
  albumId,
  watermarkVersion,
  asset,
  selected,
  onOpen,
  onToggle,
}: {
  albumId: string;
  watermarkVersion: number;
  asset: AlbumAssetRecord;
  selected: boolean;
  onOpen: () => void;
  onToggle: () => void;
}) {
  const [loaded, setLoaded] = useState(false);
  const blurUrl = useMemo(() => decodeThumbhashToDataUrl(asset.thumbhash), [asset.thumbhash]);
  const timeMatch = asset.fileCreatedAt?.match(/T(\d{2}:\d{2})/);
  const timeText = timeMatch ? timeMatch[1] : null;

  return (
    <div
      className={`group relative mb-3 break-inside-avoid overflow-hidden rounded-2xl bg-zinc-200 transition-all duration-200 sm:mb-4 ${
        selected
          ? "ring-[3px] ring-amber-500 ring-offset-2 ring-offset-[#FAF9F6]"
          : "ring-1 ring-zinc-200/80 hover:ring-zinc-400"
      }`}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === "Enter") onOpen();
        }}
        className="relative w-full cursor-pointer overflow-hidden bg-zinc-800"
        style={{
          aspectRatio: String(asset.aspectRatio || 1.5),
          backgroundImage: blurUrl ? `url(${blurUrl})` : undefined,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <img
          src={`/api/media/watermarked/${albumId}/${asset.immichAssetId}?v=grid&wv=${watermarkVersion}`}
          alt={`Foto #${asset.photoNumber}`}
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          className={`no-select-media h-full w-full object-cover transition-all duration-300 group-hover:scale-[1.03] ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />

        {/* Subtle gradient footer for readability */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-zinc-950/75 to-transparent" />

        <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-white">
          <span className="rounded-md bg-zinc-950/70 px-1.5 py-0.5 font-mono text-[11px] font-bold backdrop-blur-sm">
            #{String(asset.photoNumber).padStart(3, "0")}
          </span>
          {timeText && (
            <span className="font-mono text-[10px] font-medium text-zinc-200/90">
              {timeText}
            </span>
          )}
        </div>
      </div>

      {/* Tap-friendly selection button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        aria-label={selected ? "Hapus dari keranjang" : "Pilih foto ke keranjang"}
        className={`absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full shadow-md transition-all active:scale-90 ${
          selected
            ? "bg-amber-400 text-zinc-950"
            : "border border-white/50 bg-zinc-950/60 text-white backdrop-blur-sm hover:bg-zinc-950/85"
        }`}
      >
        <Check className={`h-4 w-4 ${selected ? "stroke-[3]" : "opacity-80"}`} />
      </button>
    </div>
  );
}

export function AlbumGalleryClient({
  album,
  hours,
  initialAssets,
  initialTotal,
  initialTotalPages,
}: AlbumGalleryClientProps) {
  const { isInCart, toggleItem, items: cartItems, totalCount, grandTotal, totalDiscount, setDrawerOpen } =
    useCart();

  const [assets, setAssets] = useState<AlbumAssetRecord[]>(initialAssets);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(initialTotalPages);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [selectedHour, setSelectedHour] = useState<number | null>(null);
  const [sort, setSort] = useState<"asc" | "desc">("asc");
  const [searchNum, setSearchNum] = useState("");
  const [onlySelected, setOnlySelected] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const selectedCountInAlbum = useMemo(
    () => cartItems.filter((c) => c.albumId === album.id).length,
    [cartItems, album.id]
  );

  const fetchFiltered = useCallback(
    async (opts: { hour: number | null; sort: "asc" | "desc"; search: string; nextPage: number; append: boolean }) => {
      if (opts.append) setLoadingMore(true);
      else setLoading(true);
      try {
        const params = new URLSearchParams();
        if (opts.hour !== null) params.set("hour", String(opts.hour));
        params.set("sort", opts.sort);
        if (opts.search.trim()) params.set("search", opts.search.trim());
        params.set("page", String(opts.nextPage));
        params.set("limit", "60");

        const res = await fetch(`/api/albums/${album.slug}?${params.toString()}`);
        if (!res.ok) return;
        const json = (await res.json()) as {
          assets: AlbumAssetRecord[];
          pagination: { total: number; page: number; totalPages: number };
        };

        setAssets((prev) => (opts.append ? [...prev, ...json.assets] : json.assets));
        setTotal(json.pagination.total);
        setPage(json.pagination.page);
        setTotalPages(json.pagination.totalPages);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [album.slug]
  );

  // Refetch whenever filter changes (skip very first mount when default state matches SSR)
  const [hasInteracted, setHasInteracted] = useState(false);
  useEffect(() => {
    if (!hasInteracted) return;
    const timer = setTimeout(() => {
      fetchFiltered({
        hour: selectedHour,
        sort,
        search: searchNum,
        nextPage: 1,
        append: false,
      });
    }, 220);
    return () => clearTimeout(timer);
  }, [fetchFiltered, hasInteracted, searchNum, selectedHour, sort]);

  const handleToggleAsset = useCallback(
    (asset: AlbumAssetRecord) => {
      toggleItem({
        albumId: album.id,
        albumSlug: album.slug,
        albumTitle: album.title,
        immichAssetId: asset.immichAssetId,
        photoNumber: asset.photoNumber,
        aspectRatio: asset.aspectRatio,
        pricePerPhoto: album.pricePerPhoto,
        bundles: album.bundles,
        allAlbumPrice: album.allAlbumPrice,
        totalAlbumAssets: album.assetCount,
        watermarkVersion: album.watermarkVersion,
      });
    },
    [album, toggleItem]
  );

  const visibleAssets = useMemo(() => {
    if (!onlySelected) return assets;
    return assets.filter((a) => isInCart(album.id, a.immichAssetId));
  }, [album.id, assets, isInCart, onlySelected]);

  return (
    <div className="pb-28">
      {/* Dark Editorial Album Hero */}
      <section className="relative overflow-hidden bg-zinc-950 text-white">
        {album.coverAssetId && (
          <img
            src={`/api/media/watermarked/${album.id}/${album.coverAssetId}?v=grid&wv=${album.watermarkVersion}`}
            alt=""
            aria-hidden
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-20 blur-2xl"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-zinc-950/70 via-zinc-950/85 to-zinc-950" />

        <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Semua Album</span>
          </Link>

          <div className="mt-4 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight sm:text-4xl">
                {album.title}
              </h1>
              {album.description && (
                <p className="mt-2 max-w-2xl text-sm text-zinc-300">{album.description}</p>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-zinc-300">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 font-mono">
                  <Images className="h-3.5 w-3.5 text-amber-400" />
                  {album.assetCount} foto
                </span>
                {album.eventDate && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1">
                    <Calendar className="h-3.5 w-3.5 text-amber-400" />
                    {album.eventDate}
                  </span>
                )}
              </div>
            </div>

            {/* Pricing & Bundle Summary Pills */}
            <div className="flex flex-wrap gap-2">
              <div className="rounded-2xl border border-white/15 bg-white/5 px-4 py-2.5 backdrop-blur">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Harga Satuan
                </p>
                <p className="font-mono text-base font-bold text-white">
                  {formatRupiah(album.pricePerPhoto)}
                  <span className="font-sans text-xs font-normal text-zinc-400"> / foto</span>
                </p>
              </div>

              {album.bundles.map((b, idx) => (
                <div
                  key={`${b.qty}-${idx}`}
                  className="rounded-2xl border border-amber-400/35 bg-amber-400/10 px-4 py-2.5 backdrop-blur"
                >
                  <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    <Sparkles className="h-3 w-3" />
                    {b.label || `Paket ${b.qty} Foto`}
                  </p>
                  <p className="font-mono text-base font-bold text-amber-200">
                    {formatRupiah(b.totalPrice)}
                  </p>
                </div>
              ))}

              {album.allAlbumPrice !== null && (
                <div className="rounded-2xl border border-emerald-400/35 bg-emerald-400/10 px-4 py-2.5 backdrop-blur">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                    Borong Semua
                  </p>
                  <p className="font-mono text-base font-bold text-emerald-200">
                    {formatRupiah(album.allAlbumPrice)}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Sticky Discovery & Time Filter Bar */}
      <div className="sticky top-16 z-30 border-b border-zinc-200 bg-[#FAF9F6]/95 backdrop-blur-lg">
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            {/* Hour Filter Chips */}
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => {
                  setHasInteracted(true);
                  setSelectedHour(null);
                  setOnlySelected(false);
                }}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  selectedHour === null && !onlySelected
                    ? "bg-zinc-950 text-white"
                    : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
                }`}
              >
                Semua ({album.assetCount})
              </button>

              {hours.map((bucket) => (
                <button
                  key={bucket.hour}
                  type="button"
                  onClick={() => {
                    setHasInteracted(true);
                    setOnlySelected(false);
                    setSelectedHour(selectedHour === bucket.hour ? null : bucket.hour);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedHour === bucket.hour
                      ? "bg-amber-500 font-semibold text-zinc-950"
                      : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  <Clock className="h-3 w-3 opacity-70" />
                  <span>{bucket.label}</span>
                  <span className="font-mono text-[10px] opacity-75">({bucket.count})</span>
                </button>
              ))}
            </div>

            {/* Search #Number, Sort & Selected Filter */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-36 sm:flex-none">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={searchNum}
                  onChange={(e) => {
                    setHasInteracted(true);
                    setSearchNum(e.target.value);
                  }}
                  placeholder="Cari #042"
                  className="w-full rounded-full border border-zinc-200 bg-white py-1.5 pl-8 pr-3 font-mono text-xs text-zinc-900 placeholder:font-sans placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setHasInteracted(true);
                  setSort((s) => (s === "asc" ? "desc" : "asc"));
                }}
                title="Ubah urutan waktu"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
              >
                <ArrowDownUp className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{sort === "asc" ? "Terlama" : "Terbaru"}</span>
              </button>

              {selectedCountInAlbum > 0 && (
                <button
                  type="button"
                  onClick={() => setOnlySelected((v) => !v)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                    onlySelected
                      ? "bg-amber-400 text-zinc-950"
                      : "border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Dipilih ({selectedCountInAlbum})</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Photo Grid */}
      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        {loading ? (
          <div className="flex items-center justify-center py-24 text-zinc-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
            <span className="text-sm font-medium">Memuat foto...</span>
          </div>
        ) : visibleAssets.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-zinc-300 bg-white py-16 text-center">
            <p className="text-base font-semibold text-zinc-900">
              Tidak ada foto yang cocok dengan filter ini
            </p>
            <button
              type="button"
              onClick={() => {
                setHasInteracted(true);
                setSelectedHour(null);
                setSearchNum("");
                setOnlySelected(false);
              }}
              className="mt-4 rounded-full bg-zinc-950 px-5 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <>
            <div className="mb-4 flex items-center justify-between text-xs text-zinc-500">
              <span>
                Menampilkan <strong className="text-zinc-900">{visibleAssets.length}</strong> dari{" "}
                <strong className="text-zinc-900">{onlySelected ? visibleAssets.length : total}</strong>{" "}
                foto • Ketuk foto untuk perbesar, ketuk tombol centang untuk memilih
              </span>
            </div>

            <div className="columns-2 gap-3 sm:columns-3 sm:gap-4 lg:columns-4">
              {visibleAssets.map((asset, idx) => (
                <PhotoTile
                  key={asset.immichAssetId}
                  albumId={album.id}
                  watermarkVersion={album.watermarkVersion}
                  asset={asset}
                  selected={isInCart(album.id, asset.immichAssetId)}
                  onOpen={() => setLightboxIdx(idx)}
                  onToggle={() => handleToggleAsset(asset)}
                />
              ))}
            </div>

            {!onlySelected && page < totalPages && (
              <div className="mt-10 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() =>
                    fetchFiltered({
                      hour: selectedHour,
                      sort,
                      search: searchNum,
                      nextPage: page + 1,
                      append: true,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-full border border-zinc-300 bg-white px-7 py-3 text-sm font-semibold text-zinc-900 shadow-sm transition-colors hover:bg-zinc-950 hover:text-white disabled:opacity-50"
                >
                  {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    Muat Lebih Banyak ({total - assets.length} foto lagi)
                  </span>
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* Lightbox */}
      {lightboxIdx !== null && (
        <PhotoLightbox
          albumId={album.id}
          watermarkVersion={album.watermarkVersion}
          assets={visibleAssets}
          currentIndex={lightboxIdx}
          onClose={() => setLightboxIdx(null)}
          onChangeIndex={(next) => setLightboxIdx(next)}
          isSelected={(assetId) => isInCart(album.id, assetId)}
          onToggleSelect={handleToggleAsset}
        />
      )}

      {/* Sticky Bottom Checkout Bar */}
      {totalCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 px-4 py-3 shadow-[0_-8px_30px_rgba(0,0,0,0.08)] backdrop-blur-lg">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400 font-mono text-sm font-bold text-zinc-950">
                {totalCount}
              </span>
              <div>
                <p className="text-xs font-medium text-zinc-500">
                  {totalCount} foto dipilih
                  {totalDiscount > 0 && (
                    <span className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 font-semibold text-emerald-700">
                      Hemat {formatRupiah(totalDiscount)}
                    </span>
                  )}
                </p>
                <p className="font-mono text-base font-bold text-zinc-950">
                  {formatRupiah(grandTotal)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="hidden items-center gap-1.5 rounded-full border border-zinc-300 px-4 py-2.5 text-sm font-semibold text-zinc-800 hover:bg-zinc-100 sm:inline-flex"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Lihat Keranjang</span>
              </button>
              <Link
                href="/checkout"
                className="inline-flex items-center gap-2 rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-zinc-800"
              >
                <span>Checkout QRIS</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

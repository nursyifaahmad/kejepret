"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { AlbumAssetRecord } from "@/lib/types";

interface PhotoLightboxProps {
  albumId: string;
  watermarkVersion: number;
  assets: AlbumAssetRecord[];
  currentIndex: number;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
  isSelected: (assetId: string) => boolean;
  onToggleSelect: (asset: AlbumAssetRecord) => void;
}

function formatPhotoTime(isoLike: string | null): string | null {
  if (!isoLike) return null;
  const match = isoLike.match(/T(\d{2}:\d{2})/);
  return match ? `${match[1]} WIB` : null;
}

export function PhotoLightbox({
  albumId,
  watermarkVersion,
  assets,
  currentIndex,
  onClose,
  onChangeIndex,
  isSelected,
  onToggleSelect,
}: PhotoLightboxProps) {
  const [zoomed, setZoomed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const previewImgRef = useRef<HTMLImageElement | null>(null);

  const asset = assets[currentIndex];
  const selected = asset ? isSelected(asset.immichAssetId) : false;

  useEffect(() => {
    setZoomed(false);
    // If browser already cached/preloaded this 960px preview, show it instantaneously
    const el = previewImgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setImgLoaded(true);
    } else {
      setImgLoaded(false);
    }
  }, [currentIndex]);

  // Silently preload adjacent lightbox previews so swiping feels instantaneous
  useEffect(() => {
    const neighbors = [assets[currentIndex + 1], assets[currentIndex - 1]].filter(Boolean);
    const loaders = neighbors.map((n) => {
      const img = new window.Image();
      img.src = `/api/media/watermarked/${albumId}/${n.immichAssetId}?v=preview&wv=${watermarkVersion}`;
      return img;
    });
    return () => {
      for (const img of loaders) img.src = "";
    };
  }, [albumId, assets, currentIndex, watermarkVersion]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && currentIndex > 0) {
        onChangeIndex(currentIndex - 1);
      } else if (e.key === "ArrowRight" && currentIndex < assets.length - 1) {
        onChangeIndex(currentIndex + 1);
      } else if (e.key === " " && asset) {
        e.preventDefault();
        onToggleSelect(asset);
      }
    };
    window.addEventListener("keydown", handleKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.body.style.overflow = "";
    };
  }, [asset, assets.length, currentIndex, onChangeIndex, onClose, onToggleSelect]);

  if (!asset) return null;

  const gridUrl = `/api/media/watermarked/${albumId}/${asset.immichAssetId}?v=grid&wv=${watermarkVersion}`;
  const previewUrl = `/api/media/watermarked/${albumId}/${asset.immichAssetId}?v=preview&wv=${watermarkVersion}`;
  const timeLabel = formatPhotoTime(asset.fileCreatedAt);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#09090B]/95 text-white backdrop-blur-md"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="rounded-lg bg-white/10 px-2.5 py-1 font-mono text-sm font-bold text-amber-300">
            #{String(asset.photoNumber).padStart(3, "0")}
          </span>
          {timeLabel && (
            <span className="hidden items-center gap-1.5 text-xs text-zinc-400 sm:inline-flex">
              <Clock className="h-3.5 w-3.5" />
              {timeLabel}
            </span>
          )}
          <span className="font-mono text-xs text-zinc-500">
            {currentIndex + 1} / {assets.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
          >
            {zoomed ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
            <span className="hidden sm:inline">{zoomed ? "Reset Zoom" : "Perbesar"}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup lightbox"
            className="rounded-full border border-white/15 bg-white/5 p-2 text-zinc-200 hover:bg-white/15"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Image Stage */}
      <div className="relative flex flex-1 items-center justify-center overflow-auto p-3 sm:p-6">
        {currentIndex > 0 && (
          <button
            type="button"
            onClick={() => onChangeIndex(currentIndex - 1)}
            aria-label="Foto sebelumnya"
            className="fixed left-3 top-1/2 z-20 -translate-y-1/2 rounded-full border border-white/15 bg-zinc-950/75 p-2.5 text-white shadow-lg backdrop-blur transition-colors hover:bg-zinc-800 sm:left-6 sm:p-3"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}

        {currentIndex < assets.length - 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex(currentIndex + 1)}
            aria-label="Foto berikutnya"
            className="fixed right-3 top-1/2 z-20 -translate-y-1/2 rounded-full border border-white/15 bg-zinc-950/75 p-2.5 text-white shadow-lg backdrop-blur transition-colors hover:bg-zinc-800 sm:right-6 sm:p-3"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}

        {/* Instant Grid-First Progressive Stage: shows already-cached grid photo at 0ms while 960px loads */}
        <div className="relative flex items-center justify-center">
          {!imgLoaded && (
            <img
              src={gridUrl}
              alt={`Preview cepat Foto #${asset.photoNumber}`}
              draggable={false}
              className="no-select-media max-h-[calc(100vh-165px)] max-w-full rounded-lg object-contain opacity-95"
            />
          )}

          {!imgLoaded && (
            <div className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-zinc-950/75 px-3 py-1 text-[11px] font-medium text-zinc-200 backdrop-blur">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-zinc-500 border-t-amber-400" />
              <span>Memuat detail...</span>
            </div>
          )}

          <img
            ref={previewImgRef}
            key={previewUrl}
            src={previewUrl}
            alt={`Foto #${asset.photoNumber}`}
            draggable={false}
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgLoaded(true)}
            onClick={() => setZoomed((z) => !z)}
            className={`no-select-media rounded-lg object-contain transition-opacity duration-200 ${
              imgLoaded
                ? "relative opacity-100"
                : "pointer-events-none absolute inset-0 h-full w-full opacity-0"
            } ${
              zoomed
                ? "max-h-none max-w-none scale-100 cursor-zoom-out sm:w-[1100px]"
                : "max-h-[calc(100vh-165px)] max-w-full cursor-zoom-in"
            }`}
          />
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-zinc-950/80 px-4 py-3.5 sm:px-6">
        <p className="text-xs text-zinc-400">
          Preview ber-watermark • Tekan <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px]">Spasi</kbd> untuk pilih cepat
        </p>

        <button
          type="button"
          onClick={() => onToggleSelect(asset)}
          className={`inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-bold transition-all active:scale-[0.98] ${
            selected
              ? "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
              : "bg-amber-400 text-zinc-950 hover:bg-amber-300"
          }`}
        >
          {selected ? (
            <>
              <Check className="h-4 w-4 stroke-[2.5]" />
              <span>Sudah di Keranjang</span>
            </>
          ) : (
            <>
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Masukkan Keranjang</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

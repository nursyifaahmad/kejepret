"use client";

import Link from "next/link";
import { ArrowRight, ShoppingBag, Sparkles, Trash2, X } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { formatRupiah } from "@/lib/pricing";

export function CartDrawer() {
  const {
    drawerOpen,
    setDrawerOpen,
    groups,
    totalCount,
    regularSubtotal,
    totalDiscount,
    grandTotal,
    removeItem,
    clearCart,
  } = useCart();

  if (!drawerOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-zinc-950/60 backdrop-blur-sm transition-opacity"
        onClick={() => setDrawerOpen(false)}
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-amber-600" />
            <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
              Keranjang Foto
            </h2>
            <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-zinc-700">
              {totalCount} foto
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Tutup keranjang"
            className="rounded-full p-2 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {totalCount === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400">
                <ShoppingBag className="h-8 w-8" />
              </div>
              <p className="text-base font-semibold text-zinc-900">
                Keranjang masih kosong
              </p>
              <p className="mt-1 max-w-xs text-sm text-zinc-500">
                Buka album acara lalu pilih foto favorit Anda untuk ditebus tanpa watermark.
              </p>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="mt-5 rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800"
              >
                Jelajahi Album
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {groups.map((group) => (
                <div
                  key={group.albumId}
                  className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div>
                      <Link
                        href={`/album/${group.albumSlug}`}
                        onClick={() => setDrawerOpen(false)}
                        className="text-sm font-bold text-zinc-950 hover:text-amber-700"
                      >
                        {group.albumTitle}
                      </Link>
                      <p className="text-xs text-zinc-500">{group.pricing.appliedSummary}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-sm font-bold text-zinc-950">
                        {formatRupiah(group.pricing.finalTotal)}
                      </p>
                      {group.pricing.discountAmount > 0 && (
                        <p className="font-mono text-[11px] font-semibold text-emerald-600">
                          Hemat {formatRupiah(group.pricing.discountAmount)}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Smart Bundle Upsell Nudge */}
                  {group.pricing.nudge && (
                    <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span>
                        Tambah <strong>{group.pricing.nudge.needMore} foto lagi</strong> di album
                        ini untuk aktifkan paket {group.pricing.nudge.targetQty} foto — langsung
                        hemat{" "}
                        <strong>{formatRupiah(group.pricing.nudge.potentialSavings)}</strong>!
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    {group.items.map((item) => (
                      <div
                        key={item.immichAssetId}
                        className="group relative aspect-square overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200"
                      >
                        <img
                          src={`/api/media/watermarked/${item.albumId}/${item.immichAssetId}?v=grid&wv=${item.watermarkVersion}`}
                          alt={`Foto #${item.photoNumber}`}
                          className="no-select-media h-full w-full object-cover"
                          draggable={false}
                          onContextMenu={(e) => e.preventDefault()}
                        />
                        <span className="absolute bottom-1 left-1 rounded bg-zinc-950/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                          #{String(item.photoNumber).padStart(3, "0")}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeItem(item.albumId, item.immichAssetId)}
                          title="Hapus dari keranjang"
                          className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-zinc-950/75 text-white transition-colors hover:bg-red-600"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={clearCart}
                  className="text-xs font-medium text-zinc-500 underline-offset-2 hover:text-red-600 hover:underline"
                >
                  Kosongkan keranjang
                </button>
              </div>
            </div>
          )}
        </div>

        {totalCount > 0 && (
          <div className="border-t border-zinc-200 bg-white px-5 py-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal ({totalCount} foto)</span>
                <span className="font-mono">{formatRupiah(regularSubtotal)}</span>
              </div>
              {totalDiscount > 0 && (
                <div className="flex justify-between font-medium text-emerald-600">
                  <span>Diskon Paket Hemat</span>
                  <span className="font-mono">-{formatRupiah(totalDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-zinc-100 pt-2 text-base font-bold text-zinc-950">
                <span>Total Bayar</span>
                <span className="font-mono text-lg">{formatRupiah(grandTotal)}</span>
              </div>
            </div>

            <Link
              href="/checkout"
              onClick={() => setDrawerOpen(false)}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-zinc-800 active:scale-[0.99]"
            >
              <span>Lanjut Pembayaran QRIS</span>
              <ArrowRight className="h-4 w-4 text-amber-400" />
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}

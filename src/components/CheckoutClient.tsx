"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Check,
  Loader2,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { formatRupiah } from "@/lib/pricing";
import type { PaymentMethod } from "@/lib/types";

export function CheckoutClient({
  uniqueCodeEnabled,
  cashEnabled = true,
}: {
  uniqueCodeEnabled: boolean;
  cashEnabled?: boolean;
}) {
  const router = useRouter();
  const {
    hydrated,
    groups,
    items,
    totalCount,
    regularSubtotal,
    totalDiscount,
    grandTotal,
    removeItem,
    clearCart,
    saveRecentOrder,
  } = useCart();

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(
    cashEnabled ? null : "qris",
  );
  const [buyerName, setBuyerName] = useState("");
  const [buyerWhatsapp, setBuyerWhatsapp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveMethod: PaymentMethod | null = cashEnabled ? paymentMethod : "qris";
  const backToAlbumHref = groups.length === 1 ? `/album/${groups[0].albumSlug}` : "/";

  function handleSelectMethod(method: PaymentMethod) {
    setError(null);
    setPaymentMethod(method);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function handleBackToMethod() {
    setError(null);
    setPaymentMethod(null);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveMethod) return;

    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buyerName,
          buyerWhatsapp,
          paymentMethod: effectiveMethod,
          items: items.map((i) => ({
            albumId: i.albumId,
            immichAssetId: i.immichAssetId,
          })),
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        orderCode?: string;
        accessToken?: string;
        totalAmount?: number;
        redirectUrl?: string;
      };

      if (!res.ok || !json.orderCode || !json.accessToken) {
        setError(json.error || "Gagal membuat pesanan. Periksa kembali data Anda.");
        setSubmitting(false);
        return;
      }

      saveRecentOrder({
        orderCode: json.orderCode,
        accessToken: json.accessToken,
        buyerName: buyerName.trim(),
        totalAmount: json.totalAmount ?? grandTotal,
        createdAt: new Date().toISOString(),
      });
      clearCart();
      router.push(json.redirectUrl || `/order/${json.orderCode}?token=${json.accessToken}`);
    } catch {
      setError("Koneksi terputus. Silakan coba lagi.");
      setSubmitting(false);
    }
  }

  if (!hydrated) {
    return (
      <div className="flex items-center justify-center py-28 text-zinc-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
        <span>Memuat keranjang...</span>
      </div>
    );
  }

  if (totalCount === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-zinc-200/70 text-zinc-500">
          <ShoppingBag className="h-8 w-8" />
        </div>
        <h1 className="mt-5 font-[family-name:var(--font-display)] text-2xl font-bold text-zinc-950">
          Keranjang Anda Kosong
        </h1>
        <p className="mt-2 text-sm text-zinc-500">
          Silakan pilih foto yang ingin ditebus dari album terlebih dahulu.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-zinc-950 px-6 py-3 text-sm font-semibold text-white hover:bg-zinc-800"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Daftar Album</span>
        </Link>
      </div>
    );
  }

  /* ============================================================================
   * STEP 1: Pilih Metode Pembayaran (tampil pertama kali saat klik Lanjut Bayar)
   * ============================================================================ */
  if (effectiveMethod === null) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <Link
          href={backToAlbumHref}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali pilih foto</span>
        </Link>

        {/* 2-Step Indicator */}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <div className="flex items-center gap-2.5 rounded-2xl border border-zinc-950 bg-zinc-950 px-4 py-3 text-white shadow-sm">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-400 font-mono text-xs font-bold text-zinc-950">
              1
            </span>
            <span className="truncate text-xs font-bold sm:text-sm">Pilih Metode Pembayaran</span>
          </div>
          <div className="flex items-center gap-2.5 rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-zinc-400">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-100 font-mono text-xs font-bold text-zinc-500">
              2
            </span>
            <span className="truncate text-xs font-semibold sm:text-sm">
              Data Pemesan &amp; Ringkasan
            </span>
          </div>
        </div>

        <div className="mt-7">
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
            Pilih Metode Pembayaran
          </h1>
          <p className="mt-1.5 text-sm text-zinc-600">
            Silakan pilih cara pembayaran untuk{" "}
            <strong className="text-zinc-950">
              {totalCount} foto ({formatRupiah(grandTotal)})
            </strong>{" "}
            sebelum mengisi data pemesan.
          </p>
        </div>

        {/* Payment Method Cards */}
        <div className="mt-7 grid gap-4 sm:grid-cols-2">
          {/* QRIS Card */}
          <button
            type="button"
            onClick={() => handleSelectMethod("qris")}
            className="group flex flex-col rounded-3xl border border-zinc-200 bg-white p-6 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-zinc-950 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-zinc-950/20"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 transition-colors group-hover:bg-amber-400 group-hover:text-zinc-950">
                <QrCode className="h-6 w-6" />
              </span>
              <span className="rounded-full bg-zinc-100 px-3 py-1 text-[11px] font-semibold text-zinc-600">
                Transfer Digital
              </span>
            </div>

            <h2 className="mt-5 font-[family-name:var(--font-display)] text-xl font-bold text-zinc-950">
              QRIS
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
              Bayar cepat lewat GoPay, DANA, OVO, ShopeePay, atau aplikasi m-Banking apa saja.
            </p>

            <ul className="mt-4 space-y-2 text-xs text-zinc-600">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>Kode QRIS langsung tampil di layar</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>Upload bukti bayar → verifikasi admin</span>
              </li>
            </ul>

            <div className="mt-6 flex w-full items-center justify-between rounded-xl bg-zinc-950 px-4 py-3 text-sm font-bold text-white transition-colors group-hover:bg-zinc-800">
              <span>Pilih QRIS</span>
              <ArrowRight className="h-4 w-4 text-amber-400 transition-transform group-hover:translate-x-0.5" />
            </div>
          </button>

          {/* Cash / Tunai Card */}
          <button
            type="button"
            onClick={() => handleSelectMethod("cash")}
            className="group flex flex-col rounded-3xl border border-zinc-200 bg-white p-6 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-emerald-700 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800 transition-colors group-hover:bg-emerald-600 group-hover:text-white">
                <Banknote className="h-6 w-6" />
              </span>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
                Bayar Langsung
              </span>
            </div>

            <h2 className="mt-5 font-[family-name:var(--font-display)] text-xl font-bold text-zinc-950">
              Cash / Tunai
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
              Bayar uang tunai langsung kepada admin/fotografer tanpa perlu upload bukti transfer.
            </p>

            <ul className="mt-4 space-y-2 text-xs text-zinc-600">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>Nominal Rupiah bulat tanpa kode unik</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>Bayar langsung → admin validasi → unduh HD</span>
              </li>
            </ul>

            <div className="mt-6 flex w-full items-center justify-between rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white transition-colors group-hover:bg-emerald-700">
              <span>Pilih Cash / Tunai</span>
              <ArrowRight className="h-4 w-4 text-emerald-100 transition-transform group-hover:translate-x-0.5" />
            </div>
          </button>
        </div>

        <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-zinc-200/80 bg-white/80 px-4 py-3.5 text-xs text-zinc-600">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <p>
            Tanpa perlu buat akun. Setelah pembayaran Anda diverifikasi oleh admin, seluruh foto
            terpilih otomatis terbuka dalam <strong>resolusi penuh asli tanpa watermark</strong>.
          </p>
        </div>
      </main>
    );
  }

  /* ============================================================================
   * STEP 2: Data Pemesan & Ringkasan Foto (setelah konsumen memilih metode)
   * ============================================================================ */
  const isCash = effectiveMethod === "cash";

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      {cashEnabled ? (
        <button
          type="button"
          onClick={handleBackToMethod}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Ganti metode pembayaran</span>
        </button>
      ) : (
        <Link
          href={backToAlbumHref}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali pilih foto</span>
        </Link>
      )}

      {cashEnabled && (
        <div className="mt-5 grid max-w-2xl grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleBackToMethod}
            className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-left text-emerald-900 transition-colors hover:bg-emerald-100/70"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
              <Check className="h-3.5 w-3.5 stroke-[3]" />
            </span>
            <span className="truncate text-xs font-bold sm:text-sm">
              Metode: {isCash ? "Cash / Tunai" : "QRIS"}
            </span>
          </button>
          <div className="flex items-center gap-2.5 rounded-2xl border border-zinc-950 bg-zinc-950 px-4 py-3 text-white shadow-sm">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-400 font-mono text-xs font-bold text-zinc-950">
              2
            </span>
            <span className="truncate text-xs font-bold sm:text-sm">
              Data Pemesan &amp; Ringkasan
            </span>
          </div>
        </div>
      )}

      <h1 className="mt-5 font-[family-name:var(--font-display)] text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
        Data Pemesan &amp; Ringkasan Foto
      </h1>
      <p className="mt-1 text-sm text-zinc-600">
        {isCash
          ? "Isi nama lengkap dan nomor WhatsApp aktif untuk mengirim permintaan validasi pembayaran Cash / Tunai."
          : "Isi nama lengkap dan nomor WhatsApp aktif untuk membuat pesanan dan menampilkan kode QRIS."}
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Buyer Form */}
        <form onSubmit={handleSubmit} className="space-y-6 lg:col-span-7">
          {/* Selected Method Summary Banner */}
          <div
            className={`flex items-center justify-between gap-3 rounded-2xl border px-5 py-4 ${
              isCash
                ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                : "border-zinc-200 bg-white text-zinc-950 shadow-xs"
            }`}
          >
            <div className="flex items-center gap-3.5">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  isCash ? "bg-emerald-600 text-white" : "bg-zinc-950 text-amber-400"
                }`}
              >
                {isCash ? <Banknote className="h-5 w-5" /> : <QrCode className="h-5 w-5" />}
              </span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider opacity-70">
                  Metode Pembayaran Dipilih
                </p>
                <p className="text-sm font-bold">
                  {isCash ? "Cash / Tunai (Bayar Langsung)" : "QRIS (Transfer Digital)"}
                </p>
              </div>
            </div>

            {cashEnabled && (
              <button
                type="button"
                onClick={handleBackToMethod}
                className="shrink-0 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-bold text-zinc-800 transition-colors hover:bg-zinc-100"
              >
                Ganti
              </button>
            )}
          </div>

          <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-7">
            <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
              Data Pemesan
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Nomor WhatsApp juga digunakan sebagai verifikasi keamanan jika Anda membuka kembali
              pesanan lewat halaman Cek Pesanan.
            </p>

            {error && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {error}
              </div>
            )}

            <div className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-zinc-800">
                  Nama Lengkap <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-sm text-zinc-950 focus:border-zinc-950 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-zinc-800">
                  Nomor WhatsApp Aktif <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={buyerWhatsapp}
                  onChange={(e) => setBuyerWhatsapp(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 font-mono text-sm text-zinc-950 focus:border-zinc-950 focus:outline-none"
                />
              </div>
            </div>

            <div
              className={`mt-6 flex items-start gap-2.5 rounded-2xl p-4 text-xs ${
                isCash
                  ? "border border-emerald-200 bg-emerald-50 text-emerald-950"
                  : "bg-zinc-50 text-zinc-600"
              }`}
            >
              {isCash ? (
                <>
                  <Banknote className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <p>
                    Setelah mengirim data ini,{" "}
                    <strong>segera lakukan pembayaran cash/tunai secara langsung</strong> kepada
                    admin/fotografer agar pesanan divalidasi dan seluruh foto terpilih dapat diunduh
                    dalam <strong>resolusi tinggi tanpa watermark</strong>.
                  </p>
                </>
              ) : (
                <>
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <p>
                    Setelah klik tombol di bawah, kode QRIS akan langsung muncul. Setelah Anda
                    upload bukti transfer dan admin memverifikasi, seluruh foto terpilih otomatis
                    terbuka dalam <strong>kualitas asli tanpa watermark</strong>.
                  </p>
                </>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 px-6 py-4 text-sm font-bold text-white shadow-sm transition-all hover:bg-zinc-800 active:scale-[0.99] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {isCash ? "Mengirim Permintaan Validasi..." : "Membuat Pesanan..."}
                  </span>
                </>
              ) : (
                <>
                  <span>
                    {isCash
                      ? "Kirim Permintaan Validasi (Cash / Tunai)"
                      : "Buat Pesanan & Tampilkan QRIS"}
                  </span>
                  <ArrowRight className="h-4 w-4 text-amber-400" />
                </>
              )}
            </button>
          </div>
        </form>

        {/* Order Summary */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
                Ringkasan Foto
              </h2>
              <span className="rounded-full bg-zinc-100 px-3 py-1 font-mono text-xs font-bold text-zinc-700">
                {totalCount} foto
              </span>
            </div>

            <div className="mt-4 space-y-4">
              {groups.map((g) => (
                <div
                  key={g.albumId}
                  className="rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3.5"
                >
                  <div className="mb-2.5 flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-zinc-950">{g.albumTitle}</p>
                      <p className="text-xs text-zinc-500">{g.pricing.appliedSummary}</p>
                    </div>
                    <p className="font-mono text-sm font-bold text-zinc-950">
                      {formatRupiah(g.pricing.finalTotal)}
                    </p>
                  </div>

                  {g.pricing.nudge && (
                    <Link
                      href={`/album/${g.albumSlug}`}
                      className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 hover:bg-amber-100"
                    >
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span>
                        Tambah {g.pricing.nudge.needMore} foto lagi untuk hemat{" "}
                        <strong>{formatRupiah(g.pricing.nudge.potentialSavings)}</strong> →
                      </span>
                    </Link>
                  )}

                  <div className="grid grid-cols-4 gap-2">
                    {g.items.map((item) => (
                      <div
                        key={item.immichAssetId}
                        className="relative aspect-square overflow-hidden rounded-lg bg-zinc-200"
                      >
                        <img
                          src={`/api/media/watermarked/${item.albumId}/${item.immichAssetId}?v=grid&wv=${item.watermarkVersion}`}
                          alt={`#${item.photoNumber}`}
                          className="no-select-media h-full w-full object-cover"
                          draggable={false}
                        />
                        <span className="absolute bottom-0.5 left-0.5 rounded bg-zinc-950/75 px-1 font-mono text-[9px] text-white">
                          #{String(item.photoNumber).padStart(3, "0")}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeItem(item.albumId, item.immichAssetId)}
                          className="absolute right-0.5 top-0.5 rounded-full bg-zinc-950/70 p-1 text-white hover:bg-red-600"
                        >
                          <Trash2 className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 space-y-2 border-t border-zinc-200 pt-4 text-sm">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal ({totalCount} foto)</span>
                <span className="font-mono">{formatRupiah(regularSubtotal)}</span>
              </div>
              {totalDiscount > 0 && (
                <div className="flex justify-between font-semibold text-emerald-600">
                  <span>Diskon Paket Bundle</span>
                  <span className="font-mono">-{formatRupiah(totalDiscount)}</span>
                </div>
              )}
              {uniqueCodeEnabled && !isCash && (
                <div className="flex justify-between text-xs text-zinc-500">
                  <span>Kode Unik Verifikasi</span>
                  <span className="font-mono">+Rp 101–999</span>
                </div>
              )}
              <div className="flex justify-between border-t border-zinc-100 pt-3 text-base font-bold text-zinc-950">
                <span>{isCash ? "Total Tunai" : "Estimasi Total"}</span>
                <span className="font-mono text-lg">{formatRupiah(grandTotal)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

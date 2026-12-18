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

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("qris");
  const [buyerName, setBuyerName] = useState("");
  const [buyerWhatsapp, setBuyerWhatsapp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buyerName,
          buyerWhatsapp,
          paymentMethod: cashEnabled ? paymentMethod : "qris",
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

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Kembali pilih foto</span>
      </Link>

      <h1 className="mt-3 font-[family-name:var(--font-display)] text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
        Checkout &amp; Pilih Metode Pembayaran
      </h1>
      <p className="mt-1 text-sm text-zinc-600">
        Tanpa perlu daftar akun. Pilih pembayaran QRIS atau Cash / Tunai lalu isi nama dan WhatsApp
        Anda.
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Buyer Form */}
        <form onSubmit={handleSubmit} className="space-y-6 lg:col-span-7">
          {cashEnabled && (
            <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-7">
              <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
                1. Pilih Metode Pembayaran
              </h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("qris")}
                  className={`relative flex items-start gap-3 rounded-2xl border p-4 text-left transition-all ${
                    paymentMethod === "qris"
                      ? "border-zinc-950 bg-zinc-950 text-white shadow-md"
                      : "border-zinc-200 bg-zinc-50/70 text-zinc-900 hover:border-zinc-400"
                  }`}
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      paymentMethod === "qris"
                        ? "bg-amber-400 text-zinc-950"
                        : "bg-white text-zinc-700 shadow-xs"
                    }`}
                  >
                    <QrCode className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1 pr-5">
                    <p className="text-sm font-bold">QRIS</p>
                    <p
                      className={`mt-0.5 text-xs leading-relaxed ${
                        paymentMethod === "qris" ? "text-zinc-300" : "text-zinc-500"
                      }`}
                    >
                      Scan pakai GoPay, DANA, OVO, ShopeePay, atau m-Banking.
                    </p>
                  </div>
                  {paymentMethod === "qris" && (
                    <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-zinc-950">
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod("cash")}
                  className={`relative flex items-start gap-3 rounded-2xl border p-4 text-left transition-all ${
                    paymentMethod === "cash"
                      ? "border-zinc-950 bg-zinc-950 text-white shadow-md"
                      : "border-zinc-200 bg-zinc-50/70 text-zinc-900 hover:border-zinc-400"
                  }`}
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      paymentMethod === "cash"
                        ? "bg-emerald-400 text-zinc-950"
                        : "bg-white text-emerald-700 shadow-xs"
                    }`}
                  >
                    <Banknote className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1 pr-5">
                    <p className="text-sm font-bold">Cash / Tunai</p>
                    <p
                      className={`mt-0.5 text-xs leading-relaxed ${
                        paymentMethod === "cash" ? "text-zinc-300" : "text-zinc-500"
                      }`}
                    >
                      Bayar tunai langsung ke fotografer/admin, lalu admin validasi.
                    </p>
                  </div>
                  {paymentMethod === "cash" && (
                    <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 text-zinc-950">
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-7">
            <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
              {cashEnabled ? "2. Data Pemesan" : "Data Pemesan"}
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
                paymentMethod === "cash" && cashEnabled
                  ? "border border-emerald-200 bg-emerald-50 text-emerald-950"
                  : "bg-zinc-50 text-zinc-600"
              }`}
            >
              {paymentMethod === "cash" && cashEnabled ? (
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
                    {paymentMethod === "cash" && cashEnabled
                      ? "Mengirim Permintaan Validasi..."
                      : "Membuat Pesanan..."}
                  </span>
                </>
              ) : (
                <>
                  <span>
                    {paymentMethod === "cash" && cashEnabled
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
              {uniqueCodeEnabled && paymentMethod === "qris" && (
                <div className="flex justify-between text-xs text-zinc-500">
                  <span>Kode Unik Verifikasi</span>
                  <span className="font-mono">+Rp 101–999</span>
                </div>
              )}
              <div className="flex justify-between border-t border-zinc-100 pt-3 text-base font-bold text-zinc-950">
                <span>{paymentMethod === "cash" && cashEnabled ? "Total Tunai" : "Estimasi Total"}</span>
                <span className="font-mono text-lg">{formatRupiah(grandTotal)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

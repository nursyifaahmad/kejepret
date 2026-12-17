"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Clock, ExternalLink, Loader2, MessageCircle, ReceiptText, Search } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { formatRupiah } from "@/lib/pricing";

function formatLocalWa(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("62")) return "0" + digits.slice(2);
  return digits || "085179981104";
}

export function LookupOrderClient({
  brandName = "Kejepret",
  adminWhatsapp = "6285179981104",
}: {
  brandName?: string;
  adminWhatsapp?: string;
}) {
  const router = useRouter();
  const { recentOrders } = useCart();

  const [orderCode, setOrderCode] = useState("");
  const [whatsappLast4, setWhatsappLast4] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderCode: orderCode.trim().toUpperCase(),
          whatsappLast4: whatsappLast4.trim(),
        }),
      });
      const json = (await res.json()) as { error?: string; redirectUrl?: string };
      if (!res.ok || !json.redirectUrl) {
        setError(json.error || "Pesanan tidak ditemukan.");
        setLoading(false);
        return;
      }
      router.push(json.redirectUrl);
    } catch {
      setError("Koneksi terputus. Coba lagi.");
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-950 text-amber-400">
          <ReceiptText className="h-6 w-6" />
        </div>
        <h1 className="mt-4 font-[family-name:var(--font-display)] text-2xl font-bold text-zinc-950">
          Cek Status & Download Foto
        </h1>
        <p className="mt-1.5 text-sm text-zinc-600">
          Masukkan Kode Pesanan dan 4 digit terakhir nomor WhatsApp yang Anda gunakan saat checkout.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleLookup} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-zinc-800">
              Kode Pesanan
            </label>
            <input
              type="text"
              required
              value={orderCode}
              onChange={(e) => setOrderCode(e.target.value.toUpperCase())}
              placeholder="Contoh: KJP-261216-7X4K"
              className="w-full rounded-xl border border-zinc-300 px-4 py-3 font-mono text-sm uppercase focus:border-zinc-950 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-zinc-800">
              4 Digit Terakhir Nomor WhatsApp
            </label>
            <input
              type="text"
              required
              maxLength={4}
              pattern="\d{4}"
              inputMode="numeric"
              value={whatsappLast4}
              onChange={(e) => setWhatsappLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="Contoh: 7890"
              className="w-full rounded-xl border border-zinc-300 px-4 py-3 font-mono text-sm tracking-widest focus:border-zinc-950 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 px-5 py-3.5 text-sm font-bold text-white hover:bg-zinc-800 disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4 text-amber-400" />
            )}
            <span>Buka Halaman Pesanan</span>
          </button>
        </form>
      </div>

      {/* Saved orders in this browser */}
      {recentOrders.length > 0 && (
        <div className="mt-8">
          <h2 className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500">
            <Clock className="h-3.5 w-3.5" />
            <span>Pesanan Terakhir di Perangkat Ini</span>
          </h2>
          <div className="space-y-2.5">
            {recentOrders.map((o) => (
              <Link
                key={o.orderCode}
                href={`/order/${o.orderCode}?token=${o.accessToken}`}
                className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-white px-4 py-3.5 shadow-sm transition-colors hover:border-zinc-400"
              >
                <div>
                  <p className="font-mono text-sm font-bold text-zinc-950">{o.orderCode}</p>
                  <p className="text-xs text-zinc-500">
                    {o.buyerName} • {formatRupiah(o.totalAmount)}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-zinc-400" />
              </Link>
            ))}
          </div>
        </div>
      )}
      {/* Help box if buyer forgot Order Code or switched devices */}
      <div className="mt-8 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <MessageCircle className="h-4 w-4" />
          </span>
          <div className="text-xs leading-relaxed text-zinc-600">
            <p className="text-sm font-bold text-zinc-950">
              Lupa Kode Pesanan atau Ganti Perangkat?
            </p>
            <p className="mt-1">
              Data pesanan &amp; bukti transfer Anda tetap tersimpan aman di server kami. Hubungi
              WhatsApp Admin di{" "}
              <strong className="font-mono text-zinc-950">
                {formatLocalWa(adminWhatsapp || "6285179981104")}
              </strong>{" "}
              dengan menyebutkan nama &amp; nomor WhatsApp yang dipakai saat checkout.
            </p>
            <a
              href={`https://wa.me/${(adminWhatsapp || "6285179981104").replace(/\D/g, "")}?text=${encodeURIComponent(
                `Halo Admin ${brandName}, saya lupa Kode Pesanan / ingin meminta kembali link pesanan saya.\nNama: \nNo. WA saat checkout: `
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Chat WhatsApp Admin ({formatLocalWa(adminWhatsapp || "6285179981104")})</span>
              <ExternalLink className="h-3 w-3 opacity-80" />
            </a>
          </div>
        </div>
      </div>
    </main>
  );
}

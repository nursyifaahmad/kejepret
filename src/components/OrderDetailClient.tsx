"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Archive,
  Banknote,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  ImagePlus,
  Loader2,
  Lock,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { formatRupiah } from "@/lib/pricing";
import type { OrderItemRecord, OrderStatus, PaymentMethod } from "@/lib/types";

interface OrderApiData {
  order: {
    id: string;
    orderCode: string;
    buyerName: string;
    buyerWhatsapp: string;
    buyerNote: string;
    subtotal: number;
    discountAmount: number;
    uniqueCode: number;
    totalAmount: number;
    paymentMethod: PaymentMethod;
    status: OrderStatus;
    unlocked: boolean;
    hasProof: boolean;
    paymentSenderName: string | null;
    paymentMethodNote: string | null;
    paymentUploadedAt: string | null;
    verifiedAt: string | null;
    rejectedReason: string | null;
    downloadCount: number;
    createdAt: string;
    items: OrderItemRecord[];
  };
  brand: {
    brandName: string;
    adminWhatsapp: string;
    watermarkVersion: number;
    qrisMode: "static" | "dynamic";
    qrisMerchantName: string;
    qrisConfigured: boolean;
    paymentInstructions: string;
    cashInstructions: string;
  };
}

const QRIS_STEPS = [
  { key: "pay", label: "Bayar QRIS" },
  { key: "upload", label: "Upload Bukti" },
  { key: "verify", label: "Verifikasi Admin" },
  { key: "done", label: "Download Foto HD" },
];

const CASH_STEPS = [
  { key: "request", label: "Permintaan Tunai" },
  { key: "pay_verify", label: "Bayar Langsung & Validasi" },
  { key: "done", label: "Download Foto HD" },
];

function getActiveStepIndex(status: OrderStatus, paymentMethod: PaymentMethod): number {
  if (paymentMethod === "cash") {
    return status === "VERIFIED" ? 2 : 1;
  }
  switch (status) {
    case "PENDING_PAYMENT":
    case "REJECTED":
      return 1;
    case "WAITING_VERIFICATION":
      return 2;
    case "VERIFIED":
      return 3;
  }
}

const MANUAL_REFRESH_DURATION_MS = 2500;
const VERIFICATION_WAIT_LIMIT_MS = 5 * 60 * 1000; // 5 menit
const FALLBACK_ADMIN_WHATSAPP = "6285179981104";

function formatLocalWaDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("62")) {
    return "0" + digits.slice(2);
  }
  return digits || "085179981104";
}

function formatCountdownMs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatClockTime(date = new Date()): string {
  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function buildRefreshFeedback(
  status: OrderStatus,
  paymentMethod: PaymentMethod
): {
  message: string;
  tone: "info" | "success" | "warning";
} {
  const time = formatClockTime();
  switch (status) {
    case "VERIFIED":
      return {
        message: `Diperbarui pukul ${time} — Pembayaran terverifikasi! Foto asli tanpa watermark sudah terbuka.`,
        tone: "success",
      };
    case "WAITING_VERIFICATION":
      return {
        message:
          paymentMethod === "cash"
            ? `Diperbarui pukul ${time} — Menunggu pembayaran tunai & validasi admin.`
            : `Diperbarui pukul ${time} — Status masih menunggu verifikasi admin.`,
        tone: "info",
      };
    case "REJECTED":
      return {
        message:
          paymentMethod === "cash"
            ? `Diperbarui pukul ${time} — Permintaan pembayaran tunai ditolak admin.`
            : `Diperbarui pukul ${time} — Bukti pembayaran ditolak, silakan upload ulang.`,
        tone: "warning",
      };
    default:
      return {
        message: `Diperbarui pukul ${time} — Menunggu pembayaran QRIS & upload bukti.`,
        tone: "info",
      };
  }
}

export function OrderDetailClient({
  orderCode,
  token,
}: {
  orderCode: string;
  token: string;
}) {
  const { saveRecentOrder } = useCart();
  const [data, setData] = useState<OrderApiData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [refreshFeedback, setRefreshFeedback] = useState<{
    message: string;
    tone: "info" | "success" | "warning";
  } | null>(null);

  const manualRefreshingRef = useRef(false);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  // Proof upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [cleanLightboxItem, setCleanLightboxItem] = useState<OrderItemRecord | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const fetchOrder = useCallback(
    async (options?: { silent?: boolean; manual?: boolean }) => {
      const silent = options?.silent ?? false;
      const manual = options?.manual ?? false;

      if (manual) {
        if (manualRefreshingRef.current) return;
        manualRefreshingRef.current = true;
        setManualRefreshing(true);
        setRefreshFeedback(null);
        if (feedbackTimerRef.current) {
          clearTimeout(feedbackTimerRef.current);
          feedbackTimerRef.current = null;
        }
      } else if (silent) {
        if (manualRefreshingRef.current) return;
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const fetchPromise = fetch(
          `/api/orders/${encodeURIComponent(orderCode)}?token=${encodeURIComponent(token)}`,
          { cache: "no-store" }
        );

        const [res] = manual
          ? await Promise.all([
              fetchPromise,
              new Promise((resolve) => setTimeout(resolve, MANUAL_REFRESH_DURATION_MS)),
            ])
          : [await fetchPromise];

        if (!mountedRef.current) return;

        const json = (await res.json()) as OrderApiData & { error?: string };
        if (!res.ok) {
          setError(json.error || "Gagal memuat pesanan.");
          return;
        }
        setError(null);
        setData(json);
        if (token) {
          saveRecentOrder({
            orderCode: json.order.orderCode,
            accessToken: token,
            buyerName: json.order.buyerName,
            totalAmount: json.order.totalAmount,
            createdAt: json.order.createdAt,
          });
        }
        if (manual) {
          setRefreshFeedback(buildRefreshFeedback(json.order.status, json.order.paymentMethod));
          feedbackTimerRef.current = setTimeout(() => {
            if (mountedRef.current) setRefreshFeedback(null);
          }, 5000);
        }
      } catch {
        if (!mountedRef.current) return;
        if (manual) {
          setRefreshFeedback({
            message: "Gagal memeriksa status. Periksa koneksi internet lalu coba lagi.",
            tone: "warning",
          });
        } else {
          setError("Gagal terhubung ke server.");
        }
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
          if (manual) {
            setManualRefreshing(false);
          }
        }
        if (manual) {
          manualRefreshingRef.current = false;
        }
      }
    },
    [orderCode, saveRecentOrder, token]
  );

  useEffect(() => {
    fetchOrder({ silent: false });
  }, [fetchOrder]);

  // Auto-poll every 10s while waiting for admin verification so photos unlock automatically!
  useEffect(() => {
    if (data?.order.status !== "WAITING_VERIFICATION") return;
    const interval = setInterval(() => {
      fetchOrder({ silent: true });
    }, 10_000);
    return () => clearInterval(interval);
  }, [data?.order.status, fetchOrder]);

  // 1-second timer for the 5-minute verification countdown & escalation notice
  useEffect(() => {
    if (data?.order.status !== "WAITING_VERIFICATION") return;
    setNowMs(Date.now());
    const tick = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(tick);
  }, [data?.order.status]);

  function handleFilePick(file: File | null) {
    setUploadError(null);
    if (!file) {
      setSelectedFile(null);
      setPreviewUrl(null);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError("Ukuran gambar maksimal 10 MB.");
      return;
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function handleUploadProof(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError("Pilih foto/screenshot bukti bayar terlebih dahulu.");
      return;
    }
    setUploading(true);
    setUploadError(null);

    try {
      const fd = new FormData();
      fd.append("file", selectedFile);

      const res = await fetch(
        `/api/orders/${encodeURIComponent(orderCode)}/proof?token=${encodeURIComponent(token)}`,
        { method: "POST", body: fd }
      );
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setUploadError(json.error || "Gagal mengunggah bukti bayar.");
        setUploading(false);
        return;
      }

      setSelectedFile(null);
      setPreviewUrl(null);
      await fetchOrder({ silent: true });
    } catch {
      setUploadError("Koneksi terputus saat mengunggah bukti.");
    } finally {
      setUploading(false);
    }
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-28 text-zinc-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
        <span>Memuat detail pesanan...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-red-600">
          <Lock className="h-7 w-7" />
        </div>
        <h1 className="mt-4 font-[family-name:var(--font-display)] text-xl font-bold text-zinc-950">
          Tidak Dapat Membuka Pesanan
        </h1>
        <p className="mt-2 text-sm text-zinc-600">
          {error || "Link pesanan tidak lengkap atau tidak valid."}
        </p>
        <Link
          href="/cek-pesanan"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-zinc-950 px-6 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800"
        >
          Verifikasi via Cek Pesanan
        </Link>
      </div>
    );
  }

  const { order, brand } = data;
  const isCash = order.paymentMethod === "cash";
  const steps = isCash ? CASH_STEPS : QRIS_STEPS;
  const activeStep = getActiveStepIndex(order.status, order.paymentMethod);
  const qrisImgUrl = `/api/orders/${encodeURIComponent(order.orderCode)}/qris?token=${encodeURIComponent(token)}`;
  const proofImgUrl = `/api/orders/${encodeURIComponent(order.orderCode)}/proof?token=${encodeURIComponent(token)}&t=${encodeURIComponent(order.paymentUploadedAt || "1")}`;
  const zipUrl = `/api/orders/${encodeURIComponent(order.orderCode)}/download-zip?token=${encodeURIComponent(token)}`;

  const effectiveAdminWa = (brand.adminWhatsapp || FALLBACK_ADMIN_WHATSAPP).replace(/\D/g, "");
  const displayAdminWa = formatLocalWaDisplay(effectiveAdminWa);

  const uploadedTimestampMs = order.paymentUploadedAt
    ? Date.parse(order.paymentUploadedAt)
    : Date.parse(order.createdAt);
  const elapsedWaitMs =
    Number.isFinite(uploadedTimestampMs) ? Math.max(0, nowMs - uploadedTimestampMs) : 0;
  const remainingWaitMs = Math.max(0, VERIFICATION_WAIT_LIMIT_MS - elapsedWaitMs);
  const isOverFiveMinutes =
    order.status === "WAITING_VERIFICATION" && elapsedWaitMs >= VERIFICATION_WAIT_LIMIT_MS;

  const adminWaUrl = `https://wa.me/${effectiveAdminWa}?text=${encodeURIComponent(
    isCash
      ? `Halo Admin ${brand.brandName}, saya ${order.buyerName} memilih pembayaran Cash / Tunai untuk pesanan *${order.orderCode}* sebesar ${formatRupiah(order.totalAmount)} (${order.items.length} foto). Saya ingin melakukan pembayaran tunai secara langsung agar bisa segera divalidasi, terima kasih!`
      : isOverFiveMinutes
      ? `Halo Admin ${brand.brandName}, pesanan saya *${order.orderCode}* a.n. ${order.buyerName} (${formatRupiah(order.totalAmount)}) sudah lebih dari 5 menit menunggu verifikasi pembayaran QRIS. Mohon bantuannya untuk dicek ya, terima kasih!`
      : `Halo Admin ${brand.brandName}, saya ${order.buyerName} sudah mengunggah bukti pembayaran QRIS untuk pesanan *${order.orderCode}* sebesar ${formatRupiah(order.totalAmount)}. Mohon bantu verifikasi ya, terima kasih!`
  )}`;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {/* Header Order Identity + Copy Link */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-lg bg-zinc-950 px-3 py-1 font-mono text-sm font-bold text-amber-400">
              {order.orderCode}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                isCash
                  ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                  : "bg-zinc-100 text-zinc-700"
              }`}
            >
              {isCash ? <Banknote className="h-3.5 w-3.5" /> : null}
              {isCash ? "Cash / Tunai" : "QRIS"}
            </span>
            {order.status === "VERIFIED" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Terverifikasi • Foto Asli Terbuka
              </span>
            )}
            {order.status === "WAITING_VERIFICATION" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                <Clock className="h-3.5 w-3.5" />
                {isCash ? "Menunggu Pembayaran & Validasi Tunai" : "Menunggu Verifikasi Admin"}
              </span>
            )}
            {order.status === "PENDING_PAYMENT" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-3 py-1 text-xs font-bold text-zinc-700">
                Menunggu Pembayaran QRIS
              </span>
            )}
            {order.status === "REJECTED" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
                <AlertTriangle className="h-3.5 w-3.5" />
                {isCash ? "Validasi Tunai Ditolak" : "Bukti Perlu Diupload Ulang"}
              </span>
            )}
          </div>
          <p className="mt-2 text-sm text-zinc-600">
            Pemesan: <strong className="text-zinc-950">{order.buyerName}</strong> •{" "}
            <span className="font-mono">{order.items.length} foto</span> • Total{" "}
            <strong className="font-mono text-zinc-950">
              {formatRupiah(order.totalAmount)}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => copyText("link", window.location.href)}
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-100"
          >
            {copiedKey === "link" ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedKey === "link" ? "Link Disalin!" : "Simpan / Salin Link Pesanan"}</span>
          </button>

          <button
            type="button"
            onClick={() => fetchOrder({ silent: true, manual: true })}
            disabled={manualRefreshing}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
              manualRefreshing
                ? "cursor-wait border-amber-300 bg-amber-50 text-amber-900"
                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
            }`}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${manualRefreshing || refreshing ? "animate-spin" : ""}`}
            />
            <span>{manualRefreshing ? "Memeriksa..." : "Cek Status"}</span>
          </button>
        </div>
      </div>

      {/* Live Manual Refresh Progress / Feedback Banner */}
      {manualRefreshing && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/90 shadow-sm"
        >
          <div className="flex items-center gap-2.5 px-4 py-3 text-xs font-semibold text-amber-950">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-600" />
            <span>Sedang memeriksa status pembayaran terbaru ke server...</span>
          </div>
          <div className="h-1 w-full bg-amber-200/70">
            <div className="animate-status-refresh h-full w-full bg-amber-500" />
          </div>
        </div>
      )}

      {!manualRefreshing && refreshFeedback && (
        <div
          role="status"
          aria-live="polite"
          className={`mt-4 flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-semibold shadow-sm ${
            refreshFeedback.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : refreshFeedback.tone === "warning"
              ? "border-red-200 bg-red-50 text-red-900"
              : "border-zinc-200 bg-white text-zinc-700"
          }`}
        >
          {refreshFeedback.tone === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : refreshFeedback.tone === "warning" ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
          ) : (
            <Clock className="h-4 w-4 shrink-0 text-amber-600" />
          )}
          <span>{refreshFeedback.message}</span>
        </div>
      )}

      {/* Progress Stepper (3 steps for Cash, 4 steps for QRIS) */}
      <div
        className={`mt-6 grid gap-2 ${
          isCash ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-4"
        }`}
      >
        {steps.map((step, idx) => {
          const done = idx < activeStep || order.status === "VERIFIED";
          const current = idx === activeStep && order.status !== "VERIFIED";
          return (
            <div
              key={step.key}
              className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-xs font-semibold ${
                done
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : current
                  ? "border-amber-300 bg-amber-50 text-amber-950"
                  : "border-zinc-200 bg-white text-zinc-400"
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                  done
                    ? "bg-emerald-600 text-white"
                    : current
                    ? "bg-amber-500 text-zinc-950"
                    : "bg-zinc-100 text-zinc-400"
                }`}
              >
                {done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
              </span>
              <span>{step.label}</span>
            </div>
          );
        })}
      </div>

      {/* VERIFIED UNLOCKED STATE */}
      {order.unlocked ? (
        <section className="mt-8 space-y-6">
          <div className="flex flex-col justify-between gap-5 rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-950 to-zinc-950 p-6 text-white shadow-lg sm:flex-row sm:items-center sm:p-8">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>PEMBAYARAN TERVERIFIKASI</span>
              </div>
              <h2 className="mt-3 font-[family-name:var(--font-display)] text-2xl font-bold sm:text-3xl">
                Foto Asli Tanpa Watermark Siap Diunduh!
              </h2>
              <p className="mt-2 text-sm text-zinc-300">
                Seluruh {order.items.length} foto pilihan Anda telah dibuka dalam resolusi penuh
                asli dari kamera. Anda dapat mengunduh satuan atau sekaligus dalam 1 file ZIP.
              </p>
            </div>

            <a
              href={zipUrl}
              className="inline-flex shrink-0 items-center justify-center gap-2.5 rounded-2xl bg-emerald-400 px-6 py-4 text-sm font-extrabold text-zinc-950 shadow-lg shadow-emerald-500/20 transition-all hover:bg-emerald-300 active:scale-[0.98]"
            >
              <Archive className="h-5 w-5" />
              <span>Download Semua ({order.items.length} Foto .ZIP)</span>
            </a>
          </div>

          {/* Unlocked Clean Unwatermarked Gallery */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {order.items.map((item) => {
              const cleanPreview = `/api/orders/${encodeURIComponent(order.orderCode)}/photos/${encodeURIComponent(item.immichAssetId)}?token=${encodeURIComponent(token)}&mode=preview`;
              const cleanDownload = `/api/orders/${encodeURIComponent(order.orderCode)}/photos/${encodeURIComponent(item.immichAssetId)}?token=${encodeURIComponent(token)}&mode=download`;

              return (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => setCleanLightboxItem(item)}
                    className="group relative block aspect-[4/3] w-full overflow-hidden bg-zinc-900"
                  >
                    <img
                      src={cleanPreview}
                      alt={`Foto Asli #${item.photoNumber}`}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span className="absolute left-2.5 top-2.5 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-bold text-zinc-950 shadow">
                      ASLI • TANPA WATERMARK
                    </span>
                  </button>
                  <div className="flex items-center justify-between p-3.5">
                    <div>
                      <p className="font-mono text-sm font-bold text-zinc-950">
                        Foto #{String(item.photoNumber).padStart(3, "0")}
                      </p>
                      <p className="text-xs text-zinc-500">{item.albumTitle}</p>
                    </div>
                    <a
                      href={cleanDownload}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-950 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-600"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download HD</span>
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : isCash ? (
        /* CASH / TUNAI PAYMENT & ADMIN VALIDATION FLOW */
        <section className="mt-8 grid gap-8 lg:grid-cols-12">
          {/* Left: Cash Summary & Order Code Card to Show Directly to Photographer/Admin */}
          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
                  Pembayaran Cash / Tunai
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-900">
                  <Banknote className="h-3.5 w-3.5" />
                  Bayar Langsung
                </span>
              </div>

              {/* Big Order Code Card to show in person */}
              <div className="mt-4 rounded-2xl bg-zinc-950 p-5 text-center text-white">
                <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                  Tunjukkan Kode Pesanan Ini ke Admin
                </p>
                <p className="mt-1.5 font-mono text-2xl font-extrabold tracking-wider text-amber-400">
                  {order.orderCode}
                </p>
                <p className="mt-1 text-xs text-zinc-300">a.n. {order.buyerName}</p>
              </div>

              {/* Exact Cash Nominal */}
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                  Total Pembayaran Tunai
                </p>
                <p className="mt-1 font-mono text-3xl font-extrabold text-zinc-950">
                  {formatRupiah(order.totalAmount)}
                </p>
                <div className="mt-2 space-y-0.5 border-t border-amber-200/70 pt-2 text-[11px] text-amber-900/80">
                  <div className="flex justify-between">
                    <span>Subtotal ({order.items.length} foto)</span>
                    <span className="font-mono">{formatRupiah(order.subtotal)}</span>
                  </div>
                  {order.discountAmount > 0 && (
                    <div className="flex justify-between font-semibold text-emerald-700">
                      <span>Diskon Paket Bundle</span>
                      <span className="font-mono">-{formatRupiah(order.discountAmount)}</span>
                    </div>
                  )}
                </div>
              </div>

              <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-zinc-600">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Data pesanan Anda sudah tersimpan aman di server walau tab tertutup atau perangkat
                  dimatikan.
                </span>
              </p>
            </div>
          </div>

          {/* Right: Direct Cash Payment Instruction & Status */}
          <div className="space-y-6 lg:col-span-7">
            {order.status === "REJECTED" && (
              <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-900">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <p className="text-sm font-bold">Validasi Pembayaran Tunai Belum Disetujui</p>
                  <p className="mt-1 text-xs leading-relaxed">
                    Alasan: <strong>{order.rejectedReason}</strong>. Silakan hubungi admin untuk
                    menyelesaikan pembayaran tunai Anda.
                  </p>
                </div>
              </div>
            )}

            <div className="rounded-3xl border border-amber-200 bg-white p-6 shadow-sm sm:p-7">
              <div className="flex items-start gap-3.5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                  <Banknote className="h-6 w-6" />
                </span>
                <div>
                  <h2 className="font-[family-name:var(--font-display)] text-xl font-bold text-zinc-950">
                    Permintaan Validasi Tunai Terkirim!
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-700">
                    <strong>
                      Segera lakukan pembayaran cash/tunai secara langsung agar bisa mengunduh foto
                      dalam resolusi tinggi tanpa watermark.
                    </strong>
                  </p>
                </div>
              </div>

              <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-950">
                <p>{brand.cashInstructions}</p>
                <p className="mt-2 text-amber-900/90">
                  Begitu admin menerima pembayaran tunai dan menekan tombol validasi, halaman ini
                  akan <strong>otomatis berubah menjadi foto asli resolusi tinggi tanpa watermark</strong>{" "}
                  siap unduh.
                </p>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <a
                  href={adminWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-700"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Hubungi Admin via WhatsApp ({displayAdminWa})</span>
                  <ExternalLink className="h-3.5 w-3.5 opacity-80" />
                </a>

                <button
                  type="button"
                  disabled={manualRefreshing}
                  onClick={() => fetchOrder({ silent: true, manual: true })}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors ${
                    manualRefreshing
                      ? "cursor-wait border-amber-300 bg-amber-50 text-amber-900"
                      : "border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50"
                  }`}
                >
                  <RefreshCw
                    className={`h-4 w-4 ${manualRefreshing || refreshing ? "animate-spin" : ""}`}
                  />
                  <span>{manualRefreshing ? "Memperbarui status..." : "Perbarui Status"}</span>
                </button>
              </div>
            </div>

            {/* Selected Photos (Locked Watermarked Preview) */}
            <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-zinc-950">
                    Foto yang Ditebus ({order.items.length})
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Watermark otomatis menghilang setelah pembayaran tunai divalidasi admin.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-600">
                  <Lock className="h-3 w-3" />
                  Terkunci
                </span>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="relative aspect-square overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200"
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    <img
                      src={`/api/media/watermarked/${item.albumId}/${item.immichAssetId}?v=grid&wv=${brand.watermarkVersion}`}
                      alt={`#${item.photoNumber}`}
                      draggable={false}
                      className="no-select-media h-full w-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1 rounded bg-zinc-950/75 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                      #{String(item.photoNumber).padStart(3, "0")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : (
        /* QRIS PAYMENT & PROOF UPLOAD FLOW */
        <section className="mt-8 grid gap-8 lg:grid-cols-12">
          {/* Left: QRIS Card & Exact Amount */}
          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
                  Pembayaran QRIS
                </h2>
                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">
                  {brand.qrisMode === "dynamic" ? "Nominal Otomatis" : "QRIS Statis"}
                </span>
              </div>

              {/* Exact Nominal Highlight */}
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                  Total yang Harus Dibayar
                </p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="font-mono text-2xl font-extrabold text-zinc-950">
                    {formatRupiah(order.totalAmount)}
                  </p>
                  <button
                    type="button"
                    onClick={() => copyText("amount", String(order.totalAmount))}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-800 shadow-sm hover:bg-zinc-100"
                  >
                    {copiedKey === "amount" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedKey === "amount" ? "Disalin" : "Salin"}</span>
                  </button>
                </div>
                <div className="mt-2 space-y-0.5 border-t border-amber-200/70 pt-2 text-[11px] text-amber-900/80">
                  <div className="flex justify-between">
                    <span>Subtotal ({order.items.length} foto)</span>
                    <span className="font-mono">{formatRupiah(order.subtotal)}</span>
                  </div>
                  {order.discountAmount > 0 && (
                    <div className="flex justify-between font-semibold text-emerald-700">
                      <span>Diskon Paket Bundle</span>
                      <span className="font-mono">-{formatRupiah(order.discountAmount)}</span>
                    </div>
                  )}
                  {order.uniqueCode > 0 && (
                    <div className="flex justify-between">
                      <span>Kode Unik Verifikasi</span>
                      <span className="font-mono">+{formatRupiah(order.uniqueCode)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* QRIS Image */}
              <div className="mt-5">
                {brand.qrisConfigured ? (
                  <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50 p-2">
                    <img
                      src={qrisImgUrl}
                      alt={`QRIS Pembayaran ${order.orderCode}`}
                      className="mx-auto w-full max-w-[340px] rounded-xl"
                    />
                    <a
                      href={`${qrisImgUrl}&download=1`}
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-xs font-bold text-zinc-900 hover:bg-zinc-100"
                    >
                      <Download className="h-4 w-4" />
                      <span>Download Gambar QRIS (untuk Scan dari Galeri)</span>
                    </a>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-amber-300 bg-amber-50/70 p-6 text-center">
                    <p className="text-sm font-semibold text-amber-950">
                      QRIS Belum Diunggah oleh Admin
                    </p>
                    <p className="mt-1 text-xs text-amber-800">
                      Silakan hubungi admin atau upload gambar QRIS di halaman Pengaturan Admin.
                    </p>
                  </div>
                )}
              </div>

              <p className="mt-4 text-xs leading-relaxed text-zinc-500">
                {brand.paymentInstructions}
              </p>
            </div>
          </div>

          {/* Right: Proof Upload or Waiting Verification Panel */}
          <div className="space-y-6 lg:col-span-7">
            {order.status === "REJECTED" && (
              <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-900">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <p className="text-sm font-bold">Bukti Pembayaran Ditolak Admin</p>
                  <p className="mt-1 text-xs leading-relaxed">
                    Alasan: <strong>{order.rejectedReason}</strong>. Silakan unggah ulang bukti
                    pembayaran yang jelas di bawah ini.
                  </p>
                </div>
              </div>
            )}

            {order.status === "WAITING_VERIFICATION" ? (
              <div className="rounded-3xl border border-amber-200 bg-white p-6 shadow-sm sm:p-7">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                    <Clock className="h-6 w-6" />
                  </span>
                  <div>
                    <h2 className="font-[family-name:var(--font-display)] text-xl font-bold text-zinc-950">
                      Bukti Pembayaran Diterima!
                    </h2>
                    <p className="mt-1 text-sm text-zinc-600">
                      Admin sedang memeriksa mutasi QRIS Anda. Halaman ini akan{" "}
                      <strong>otomatis berubah menjadi foto asli tanpa watermark</strong> begitu
                      admin klik verifikasi.
                    </p>
                  </div>
                </div>

                {order.hasProof && (
                  <div className="mt-5 overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50 p-3">
                    <p className="mb-2 text-xs font-semibold text-zinc-500">
                      Bukti Transfer yang Diunggah:
                    </p>
                    <img
                      src={proofImgUrl}
                      alt="Bukti pembayaran"
                      className="max-h-72 rounded-xl border border-zinc-200 object-contain"
                    />
                  </div>
                )}

                {/* 5-Minute Admin Verification Notice & WhatsApp Escalation */}
                <div
                  className={`mt-5 rounded-2xl border p-4 ${
                    isOverFiveMinutes
                      ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                      : "border-amber-200 bg-amber-50/70 text-amber-950"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                        isOverFiveMinutes
                          ? "bg-emerald-600 text-white"
                          : "bg-amber-200/80 text-amber-900"
                      }`}
                    >
                      <MessageCircle className="h-4 w-4" />
                    </span>
                    <div className="text-xs leading-relaxed">
                      {isOverFiveMinutes ? (
                        <>
                          <p className="text-sm font-bold text-emerald-950">
                            Sudah Lebih dari 5 Menit Belum Terverifikasi?
                          </p>
                          <p className="mt-1 text-emerald-900">
                            Mohon maaf atas keterlambatannya. Silakan langsung chat ke WhatsApp
                            Admin di{" "}
                            <a
                              href={adminWaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-mono font-bold underline decoration-emerald-600 underline-offset-2"
                            >
                              {displayAdminWa}
                            </a>{" "}
                            agar pembayaran pesanan{" "}
                            <strong className="font-mono">{order.orderCode}</strong> segera
                            diverifikasi.
                          </p>
                        </>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-amber-950">
                              Estimasi Verifikasi Maks. 5 Menit
                            </p>
                            <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-amber-800 shadow-xs">
                              {formatCountdownMs(remainingWaitMs)}
                            </span>
                          </div>
                          <p className="mt-1 text-amber-900/90">
                            Jika dalam <strong>5 menit</strong> status masih belum terverifikasi,
                            silakan chat ke WhatsApp Admin di{" "}
                            <a
                              href={adminWaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-mono font-bold text-zinc-950 underline decoration-amber-500 underline-offset-2"
                            >
                              {displayAdminWa}
                            </a>
                            .
                          </p>
                        </>
                      )}
                      <p className="mt-2 flex items-center gap-1.5 text-[11px] text-zinc-600">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>
                          Data pesanan &amp; bukti bayar Anda sudah tersimpan aman di server walau
                          tab tertutup atau perangkat dimatikan.
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <a
                    href={adminWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>
                      {isOverFiveMinutes
                        ? `Chat WhatsApp Admin (${displayAdminWa}) Sekarang`
                        : `Chat WhatsApp Admin (${displayAdminWa})`}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 opacity-80" />
                  </a>
                  <button
                    type="button"
                    disabled={manualRefreshing}
                    onClick={() => fetchOrder({ silent: true, manual: true })}
                    className={`inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors ${
                      manualRefreshing
                        ? "cursor-wait border-amber-300 bg-amber-50 text-amber-900"
                        : "border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50"
                    }`}
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${manualRefreshing || refreshing ? "animate-spin" : ""}`}
                    />
                    <span>{manualRefreshing ? "Memperbarui status..." : "Perbarui Status"}</span>
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleUploadProof}
                className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-7"
              >
                <h2 className="font-[family-name:var(--font-display)] text-xl font-bold text-zinc-950">
                  Upload Bukti Pembayaran
                </h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Unggah screenshot bukti transfer QRIS berhasil (JPG / PNG / WebP, maks 10 MB).
                </p>

                {uploadError && (
                  <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                    {uploadError}
                  </div>
                )}

                <label className="mt-5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-zinc-300 bg-zinc-50/70 p-6 text-center transition-colors hover:border-amber-500 hover:bg-amber-50/40">
                  {previewUrl ? (
                    <div className="space-y-3">
                      <img
                        src={previewUrl}
                        alt="Preview bukti transfer"
                        className="mx-auto max-h-64 rounded-xl shadow-sm"
                      />
                      <p className="text-xs font-semibold text-amber-700">
                        Ketuk untuk mengganti gambar ({selectedFile?.name})
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-zinc-600 shadow-sm">
                        <ImagePlus className="h-6 w-6" />
                      </div>
                      <p className="mt-3 text-sm font-semibold text-zinc-900">
                        Pilih Screenshot Bukti Bayar
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        Klik di sini untuk memilih gambar dari galeri atau perangkat Anda
                      </p>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
                  />
                </label>

                <button
                  type="submit"
                  disabled={uploading || !selectedFile}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 px-6 py-3.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-zinc-800 disabled:opacity-50"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Mengunggah Bukti...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4 text-amber-400" />
                      <span>Kirim Bukti Pembayaran</span>
                    </>
                  )}
                </button>
              </form>
            )}

            {/* Selected Photos (Locked Watermarked Preview) */}
            <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-zinc-950">
                    Foto yang Ditebus ({order.items.length})
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Watermark otomatis menghilang setelah pembayaran terverifikasi.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-600">
                  <Lock className="h-3 w-3" />
                  Terkunci
                </span>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="relative aspect-square overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200"
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    <img
                      src={`/api/media/watermarked/${item.albumId}/${item.immichAssetId}?v=grid&wv=${brand.watermarkVersion}`}
                      alt={`#${item.photoNumber}`}
                      draggable={false}
                      className="no-select-media h-full w-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1 rounded bg-zinc-950/75 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                      #{String(item.photoNumber).padStart(3, "0")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Clean Unwatermarked HD Lightbox */}
      {cleanLightboxItem && order.unlocked && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-[#09090B]/95 text-white backdrop-blur-md"
          onClick={() => setCleanLightboxItem(null)}
        >
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
              <span className="font-mono text-sm font-bold">
                Foto Asli #{String(cleanLightboxItem.photoNumber).padStart(3, "0")}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={`/api/orders/${encodeURIComponent(order.orderCode)}/photos/${encodeURIComponent(cleanLightboxItem.immichAssetId)}?token=${encodeURIComponent(token)}&mode=download`}
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400 px-4 py-1.5 text-xs font-bold text-zinc-950 hover:bg-emerald-300"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Full-Res</span>
              </a>
              <button
                type="button"
                onClick={() => setCleanLightboxItem(null)}
                className="rounded-full bg-white/10 p-2 hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
          <div className="flex flex-1 items-center justify-center p-4">
            <img
              src={`/api/orders/${encodeURIComponent(order.orderCode)}/photos/${encodeURIComponent(cleanLightboxItem.immichAssetId)}?token=${encodeURIComponent(token)}&mode=preview`}
              alt={`Foto Asli #${cleanLightboxItem.photoNumber}`}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[calc(100vh-110px)] max-w-full rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </main>
  );
}

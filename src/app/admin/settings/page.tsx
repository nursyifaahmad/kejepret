"use client";

import { useEffect, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  KeyRound,
  Loader2,
  QrCode,
  Save,
  Send,
  Server,
  Shield,
  Sliders,
  Sparkles,
  Upload,
} from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import type { QrisMode, WatermarkPattern } from "@/lib/types";

interface SettingsPayload {
  brandName: string;
  brandTagline: string;
  adminWhatsapp: string;
  publicBaseUrl: string;
  immichBaseUrl: string;
  hasImmichApiKey: boolean;
  watermarkText: string;
  watermarkOpacity: number;
  watermarkPattern: WatermarkPattern;
  hasWatermarkLogo: boolean;
  watermarkVersion: number;
  hasQrisImage: boolean;
  qrisRawPayload: string;
  qrisPayloadValid: boolean;
  qrisMode: QrisMode;
  qrisMerchantName: string;
  qrisUniqueCodeEnabled: boolean;
  defaultPricePerPhoto: number;
  paymentInstructions: string;
  cashEnabled: boolean;
  cashInstructions: string;
  telegramEnabled: boolean;
  hasTelegramBotToken: boolean;
  telegramChatId: string;
}

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Secret inputs not pre-filled
  const [newApiKey, setNewApiKey] = useState("");
  const [newTelegramBotToken, setNewTelegramBotToken] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  // Immich test state
  const [testingImmich, setTestingImmich] = useState(false);
  const [immichTestResult, setImmichTestResult] = useState<{
    reachable: boolean;
    version: string | null;
    authenticated: boolean;
    albumCount: number | null;
    error?: string;
  } | null>(null);

  // Telegram test state
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [telegramTestResult, setTelegramTestResult] = useState<{
    ok: boolean;
    botUsername: string | null;
    sentCount: number;
    error?: string;
  } | null>(null);

  const [uploadingQris, setUploadingQris] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [previewNonce, setPreviewNonce] = useState(1);

  async function loadSettings() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/settings", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { settings: SettingsPayload };
      setSettings(json.settings);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSettings();
  }, []);

  function flashToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError(null);

    try {
      const body: Record<string, unknown> = {
        brandName: settings.brandName,
        brandTagline: settings.brandTagline,
        adminWhatsapp: settings.adminWhatsapp,
        publicBaseUrl: settings.publicBaseUrl,
        immichBaseUrl: settings.immichBaseUrl,
        watermarkText: settings.watermarkText,
        watermarkOpacity: settings.watermarkOpacity,
        watermarkPattern: settings.watermarkPattern,
        qrisRawPayload: settings.qrisRawPayload,
        qrisMode: settings.qrisMode,
        qrisMerchantName: settings.qrisMerchantName,
        qrisUniqueCodeEnabled: settings.qrisUniqueCodeEnabled,
        defaultPricePerPhoto: settings.defaultPricePerPhoto,
        paymentInstructions: settings.paymentInstructions,
        cashEnabled: settings.cashEnabled,
        cashInstructions: settings.cashInstructions,
        telegramEnabled: settings.telegramEnabled,
        telegramChatId: settings.telegramChatId,
      };
      if (newApiKey.trim()) {
        body.immichApiKey = newApiKey.trim();
      }
      if (newTelegramBotToken.trim()) {
        body.telegramBotToken = newTelegramBotToken.trim();
      }
      if (newPassword.trim()) {
        body.currentPassword = currentPassword;
        body.newPassword = newPassword;
      }

      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { settings?: SettingsPayload; error?: string };
      if (!res.ok) {
        setError(json.error || "Gagal menyimpan pengaturan.");
        return;
      }
      if (json.settings) setSettings(json.settings);
      setNewApiKey("");
      setNewTelegramBotToken("");
      setCurrentPassword("");
      setNewPassword("");
      setPreviewNonce((n) => n + 1);
      flashToast("Pengaturan berhasil disimpan!");
    } finally {
      setSaving(false);
    }
  }

  async function handleTestTelegram() {
    if (!settings) return;
    setTestingTelegram(true);
    setTelegramTestResult(null);
    try {
      const res = await fetch("/api/admin/telegram/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          botToken: newTelegramBotToken.trim() || undefined,
          chatId: settings.telegramChatId.trim() || undefined,
        }),
      });
      const json = await res.json();
      setTelegramTestResult(json);
    } catch {
      setTelegramTestResult({
        ok: false,
        botUsername: null,
        sentCount: 0,
        error: "Gagal menghubungi server.",
      });
    } finally {
      setTestingTelegram(false);
    }
  }

  async function handleTestImmich() {
    if (!settings) return;
    setTestingImmich(true);
    setImmichTestResult(null);
    try {
      const res = await fetch("/api/admin/immich/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseUrl: settings.immichBaseUrl,
          apiKey: newApiKey.trim() || undefined,
        }),
      });
      const json = await res.json();
      setImmichTestResult(json);
    } finally {
      setTestingImmich(false);
    }
  }

  async function handleUploadAsset(type: "qris" | "watermark-logo", file: File | null) {
    if (!file) return;
    setError(null);
    if (type === "qris") setUploadingQris(true);
    else setUploadingLogo(true);

    try {
      const fd = new FormData();
      fd.append("type", type);
      fd.append("file", file);
      const res = await fetch("/api/admin/settings/upload", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        error?: string;
        decodedDynamicQris?: boolean;
        merchantName?: string | null;
      };
      if (!res.ok) {
        setError(json.error || "Upload gagal.");
        return;
      }
      await loadSettings();
      setPreviewNonce((n) => n + 1);
      if (type === "qris") {
        flashToast(
          json.decodedDynamicQris
            ? `Gambar QRIS terunggah & QRIS Dinamis otomatis aktif (${json.merchantName || "OK"})!`
            : "Gambar QRIS Statis berhasil diunggah!"
        );
      } else {
        flashToast("Logo watermark berhasil diunggah!");
      }
    } finally {
      setUploadingQris(false);
      setUploadingLogo(false);
    }
  }

  if (loading || !settings) {
    return (
      <AdminShell>
        <div className="flex items-center justify-center py-24 text-zinc-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
          <span>Memuat pengaturan...</span>
        </div>
      </AdminShell>
    );
  }

  const wmPreviewUrl = `/api/admin/watermark-preview?text=${encodeURIComponent(settings.watermarkText)}&opacity=${settings.watermarkOpacity}&pattern=${settings.watermarkPattern}&n=${previewNonce}`;

  return (
    <AdminShell>
      <div className="mb-6">
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold text-zinc-950">
          Pengaturan Website, Immich, Watermark & QRIS
        </h1>
        <p className="text-sm text-zinc-500">
          Semua perubahan disimpan aman ke database lokal tanpa perlu restart server.
        </p>
      </div>

      {toast && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6 pb-16">
        {/* 1. Brand & Kontak */}
        <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2.5">
            <Sliders className="h-5 w-5 text-amber-600" />
            <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
              Identitas Brand & Harga Default
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">Nama Brand</label>
              <input
                type="text"
                value={settings.brandName}
                onChange={(e) => setSettings({ ...settings, brandName: e.target.value })}
                className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm focus:border-zinc-950 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                Harga Default per Foto (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={settings.defaultPricePerPhoto}
                onChange={(e) =>
                  setSettings({ ...settings, defaultPricePerPhoto: Number(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 font-mono text-sm focus:border-zinc-950 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-zinc-700">Tagline Hero</label>
              <input
                type="text"
                value={settings.brandTagline}
                onChange={(e) => setSettings({ ...settings, brandTagline: e.target.value })}
                className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm focus:border-zinc-950 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                Nomor WhatsApp Admin
              </label>
              <input
                type="text"
                value={settings.adminWhatsapp}
                onChange={(e) => setSettings({ ...settings, adminWhatsapp: e.target.value })}
                placeholder="081234567890"
                className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 font-mono text-sm focus:border-zinc-950 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                URL Publik Website (untuk Link di WA)
              </label>
              <input
                type="url"
                value={settings.publicBaseUrl}
                onChange={(e) => setSettings({ ...settings, publicBaseUrl: e.target.value })}
                placeholder="https://kejepret.ahmadnursyifa.my.id"
                className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 font-mono text-sm focus:border-zinc-950 focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* 2. Koneksi Immich */}
        <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Server className="h-5 w-5 text-amber-600" />
              <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
                Koneksi Server Immich
              </h2>
            </div>
            <button
              type="button"
              onClick={handleTestImmich}
              disabled={testingImmich}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2 text-xs font-bold text-zinc-800 hover:bg-zinc-100"
            >
              {testingImmich && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Test Koneksi</span>
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">Immich Base URL</label>
              <input
                type="url"
                value={settings.immichBaseUrl}
                onChange={(e) => setSettings({ ...settings, immichBaseUrl: e.target.value })}
                placeholder="https://foto.ahmadnursyifa.my.id"
                className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 font-mono text-sm focus:border-zinc-950 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                Immich API Key{" "}
                {settings.hasImmichApiKey && (
                  <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-800">
                    Tersimpan
                  </span>
                )}
              </label>
              <input
                type="password"
                value={newApiKey}
                onChange={(e) => setNewApiKey(e.target.value)}
                placeholder={
                  settings.hasImmichApiKey
                    ? "Biarkan kosong jika tidak diubah"
                    : "Tempel API Key dari Account Settings Immich"
                }
                className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 font-mono text-sm focus:border-zinc-950 focus:outline-none"
              />
            </div>
          </div>

          {immichTestResult && (
            <div
              className={`mt-4 rounded-xl border px-4 py-3 text-xs font-semibold ${
                immichTestResult.reachable && !immichTestResult.error
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-900"
              }`}
            >
              {immichTestResult.reachable ? (
                <span>
                  Terhubung ke Immich v{immichTestResult.version}
                  {immichTestResult.authenticated
                    ? ` • API Key Valid (${immichTestResult.albumCount} album terbaca)`
                    : immichTestResult.error
                    ? ` • ${immichTestResult.error}`
                    : " • Mode Share Link aktif (API Key belum diisi)"}
                </span>
              ) : (
                <span>Gagal terhubung: {immichTestResult.error}</span>
              )}
            </div>
          )}
        </section>

        {/* 3. Notifikasi Bot Telegram */}
        <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Send className="h-5 w-5 text-sky-600" />
              <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
                Notifikasi Bot Telegram (Bukti Bayar Masuk)
              </h2>
            </div>
            <button
              type="button"
              onClick={handleTestTelegram}
              disabled={testingTelegram}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-bold text-sky-900 hover:bg-sky-100 disabled:opacity-60"
            >
              {testingTelegram ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>Kirim Pesan Test Telegram</span>
            </button>
          </div>

          <label className="mb-4 flex cursor-pointer items-center gap-2.5 rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs">
            <input
              type="checkbox"
              checked={settings.telegramEnabled}
              onChange={(e) => setSettings({ ...settings, telegramEnabled: e.target.checked })}
              className="h-4 w-4 rounded accent-zinc-950"
            />
            <span>
              <strong>Aktifkan Notifikasi Telegram Otomatis</strong> — setiap ada konsumen yang
              mengunggah bukti bayar QRIS, foto bukti beserta detail pesanan langsung dikirim ke
              Telegram Anda.
            </span>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center justify-between text-xs font-bold text-zinc-700">
                <span>
                  Telegram Bot Token{" "}
                  {settings.hasTelegramBotToken && (
                    <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-800">
                      Tersimpan
                    </span>
                  )}
                </span>
                {settings.hasTelegramBotToken && (
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch("/api/admin/settings", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ clearTelegramBotToken: true }),
                      });
                      await loadSettings();
                      flashToast("Bot Token Telegram dihapus.");
                    }}
                    className="text-[11px] font-semibold text-red-600 hover:underline"
                  >
                    Hapus Token
                  </button>
                )}
              </label>
              <input
                type="password"
                value={newTelegramBotToken}
                onChange={(e) => setNewTelegramBotToken(e.target.value)}
                placeholder={
                  settings.hasTelegramBotToken
                    ? "Biarkan kosong jika tidak diubah"
                    : "Contoh: 7123456789:AAH..."
                }
                className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 font-mono text-sm focus:border-zinc-950 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                Telegram Chat ID (Pribadi / Grup)
              </label>
              <input
                type="text"
                value={settings.telegramChatId}
                onChange={(e) => setSettings({ ...settings, telegramChatId: e.target.value })}
                placeholder="Contoh: 123456789 atau -1001234567890"
                className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 font-mono text-sm focus:border-zinc-950 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                Bisa diisi lebih dari 1 Chat ID (pisahkan dengan koma) untuk kirim ke beberapa
                admin / grup tim.
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 text-[11px] leading-relaxed text-zinc-600">
            <strong className="text-zinc-800">Cara cepat setup Bot Telegram:</strong> 1) Chat{" "}
            <span className="font-mono font-semibold text-zinc-900">@BotFather</span> lalu ketik{" "}
            <span className="font-mono">/newbot</span> untuk mendapatkan <em>Bot Token</em>. 2)
            Buka bot baru Anda lalu tekan <strong>Start</strong>. 3) Cek <em>Chat ID</em> Anda lewat{" "}
            <span className="font-mono font-semibold text-zinc-900">@userinfobot</span>, tempel di
            atas, lalu klik <strong>Kirim Pesan Test Telegram</strong> &amp; simpan.
          </div>

          {telegramTestResult && (
            <div
              className={`mt-4 rounded-xl border px-4 py-3 text-xs font-semibold ${
                telegramTestResult.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-800"
              }`}
            >
              {telegramTestResult.ok ? (
                <span>
                  Berhasil! Bot {telegramTestResult.botUsername || "Telegram"} terhubung &amp; pesan
                  test terkirim ke {telegramTestResult.sentCount} tujuan. Jangan lupa klik{" "}
                  <strong>Simpan Semua Pengaturan</strong> di bawah.
                </span>
              ) : (
                <span>{telegramTestResult.error || "Pengujian Bot Telegram gagal."}</span>
              )}
            </div>
          )}
        </section>

        {/* 4. Pembayaran QRIS */}
        <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2.5">
            <QrCode className="h-5 w-5 text-amber-600" />
            <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
              Pembayaran QRIS (Statis & Dinamis Otomatis)
            </h2>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-zinc-700">
                  Upload Gambar QRIS Anda (JPG / PNG)
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-zinc-300 bg-zinc-50 px-4 py-4 text-xs font-bold text-zinc-700 hover:border-amber-500 hover:bg-amber-50/40">
                  {uploadingQris ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4 text-amber-600" />
                  )}
                  <span>
                    {settings.hasQrisImage
                      ? "Ganti Gambar QRIS"
                      : "Pilih File Gambar QRIS Anda"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUploadAsset("qris", e.target.files?.[0] ?? null)}
                  />
                </label>
                <p className="mt-1.5 text-[11px] text-zinc-500">
                  Saat diunggah, sistem otomatis mencoba membaca string QRIS agar fitur{" "}
                  <strong>QRIS Dinamis (nominal otomatis)</strong> langsung siap pakai!
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-700">
                    Nama Merchant di Kartu QRIS
                  </label>
                  <input
                    type="text"
                    value={settings.qrisMerchantName}
                    onChange={(e) =>
                      setSettings({ ...settings, qrisMerchantName: e.target.value })
                    }
                    className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm focus:border-zinc-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-700">Mode QRIS</label>
                  <select
                    value={settings.qrisMode}
                    onChange={(e) =>
                      setSettings({ ...settings, qrisMode: e.target.value as QrisMode })
                    }
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm focus:border-zinc-950 focus:outline-none"
                  >
                    <option value="dynamic" disabled={!settings.qrisPayloadValid}>
                      QRIS Dinamis (Nominal Otomatis) {!settings.qrisPayloadValid ? "(Butuh Payload)" : ""}
                    </option>
                    <option value="static">QRIS Statis (Gambar Asli + Info Nominal)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 flex items-center justify-between text-xs font-bold text-zinc-700">
                  <span>Payload String QRIS EMVCo (Opsional / Auto-deteksi)</span>
                  {settings.qrisPayloadValid && (
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-800">
                      <Sparkles className="h-3 w-3" /> Valid untuk QRIS Dinamis
                    </span>
                  )}
                </label>
                <textarea
                  rows={2}
                  value={settings.qrisRawPayload}
                  onChange={(e) => setSettings({ ...settings, qrisRawPayload: e.target.value })}
                  placeholder="00020101021126..."
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2 font-mono text-[11px] focus:border-zinc-950 focus:outline-none"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs">
                <input
                  type="checkbox"
                  checked={settings.qrisUniqueCodeEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, qrisUniqueCodeEnabled: e.target.checked })
                  }
                  className="h-4 w-4 rounded accent-zinc-950"
                />
                <span>
                  <strong>Aktifkan Kode Unik 3 Digit</strong> (+Rp 101 s/d Rp 999) agar lebih mudah
                  mencocokkan mutasi pembayaran yang masuk bersamaan.
                </span>
              </label>

              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Instruksi Pembayaran ke Pembeli
                </label>
                <textarea
                  rows={2}
                  value={settings.paymentInstructions}
                  onChange={(e) =>
                    setSettings({ ...settings, paymentInstructions: e.target.value })
                  }
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2 text-xs focus:border-zinc-950 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 p-4 lg:col-span-5">
              {settings.hasQrisImage ? (
                <>
                  <img
                    src={`/api/media/branding/qris?n=${previewNonce}`}
                    alt="QRIS tersimpan"
                    className="max-h-72 rounded-xl border border-zinc-200 bg-white object-contain p-2 shadow-sm"
                  />
                  <p className="mt-2 text-xs font-semibold text-zinc-600">
                    Gambar QRIS Tersimpan
                  </p>
                </>
              ) : (
                <div className="py-10 text-center text-xs text-zinc-400">
                  <QrCode className="mx-auto mb-2 h-10 w-10 opacity-40" />
                  Belum ada gambar QRIS diunggah
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 4b. Pembayaran Cash / Tunai */}
        <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2.5">
            <Banknote className="h-5 w-5 text-emerald-600" />
            <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
              Pembayaran Cash / Tunai (Bayar Langsung)
            </h2>
          </div>

          <div className="space-y-4">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs">
              <input
                type="checkbox"
                checked={settings.cashEnabled}
                onChange={(e) => setSettings({ ...settings, cashEnabled: e.target.checked })}
                className="h-4 w-4 rounded accent-zinc-950"
              />
              <span>
                <strong>Aktifkan Metode Pembayaran Cash / Tunai</strong> — konsumen dapat memilih
                bayar tunai langsung di lokasi acara, lalu admin memvalidasi dari panel Pesanan
                (tanpa kode unik 3 digit).
              </span>
            </label>

            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                Instruksi / Lokasi Pembayaran Tunai untuk Konsumen
              </label>
              <textarea
                rows={2}
                value={settings.cashInstructions}
                onChange={(e) => setSettings({ ...settings, cashInstructions: e.target.value })}
                placeholder="Contoh: Temui fotografer/booth di dekat panggung utama untuk membayar tunai..."
                className="w-full rounded-xl border border-zinc-300 px-3.5 py-2 text-xs focus:border-zinc-950 focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* 5. Watermark & Live Preview */}
        <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-amber-600" />
            <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
              Watermark Sisi Server & Live Preview
            </h2>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">Teks Watermark</label>
                <input
                  type="text"
                  value={settings.watermarkText}
                  onChange={(e) => setSettings({ ...settings, watermarkText: e.target.value })}
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm focus:border-zinc-950 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">Pola Watermark</label>
                <select
                  value={settings.watermarkPattern}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      watermarkPattern: e.target.value as WatermarkPattern,
                    })
                  }
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm focus:border-zinc-950 focus:outline-none"
                >
                  <option value="diagonal">Diagonal Berulang (Rekomendasi Anti-Crop)</option>
                  <option value="center_diagonal">Badge Tengah + Diagonal</option>
                  <option value="grid">Grid Silang</option>
                </select>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs font-bold text-zinc-700">
                  <span>Opasitas Watermark</span>
                  <span className="font-mono">{settings.watermarkOpacity}%</span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={70}
                  value={settings.watermarkOpacity}
                  onChange={(e) =>
                    setSettings({ ...settings, watermarkOpacity: Number(e.target.value) })
                  }
                  className="w-full accent-zinc-950"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-zinc-700">
                  Logo PNG Tambahan di Sudut Foto (Opsional)
                </label>
                <div className="flex items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-100">
                    {uploadingLogo ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>{settings.hasWatermarkLogo ? "Ganti Logo PNG" : "Upload Logo PNG"}</span>
                    <input
                      type="file"
                      accept="image/png,image/webp"
                      className="hidden"
                      onChange={(e) =>
                        handleUploadAsset("watermark-logo", e.target.files?.[0] ?? null)
                      }
                    />
                  </label>
                  {settings.hasWatermarkLogo && (
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch("/api/admin/settings", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ clearWatermarkLogo: true }),
                        });
                        await loadSettings();
                        setPreviewNonce((n) => n + 1);
                      }}
                      className="text-xs font-semibold text-red-600 hover:underline"
                    >
                      Hapus Logo
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <p className="mb-2 text-xs font-bold text-zinc-600">
                Preview Hasil Render Server (Versi v{settings.watermarkVersion})
              </p>
              <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-900">
                <img
                  src={wmPreviewUrl}
                  alt="Preview Watermark"
                  className="w-full object-cover"
                />
              </div>
              <p className="mt-1.5 text-[11px] text-zinc-500">
                Menyimpan perubahan watermark otomatis memperbarui versi cache untuk seluruh album.
              </p>
            </div>
          </div>
        </section>

        {/* 5. Keamanan Admin */}
        <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-amber-600" />
            <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-zinc-950">
              Ubah Password Admin (Opsional)
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                Password Saat Ini
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Kosongkan jika tidak mengubah password"
                className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm focus:border-zinc-950 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                Password Baru (min. 6 karakter)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Password admin baru"
                className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm focus:border-zinc-950 focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Floating Save Bar */}
        <div className="sticky bottom-4 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-2xl bg-zinc-950 px-7 py-3.5 text-sm font-bold text-white shadow-xl transition-all hover:bg-zinc-800 disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4 text-amber-400" />
            )}
            <span>Simpan Semua Pengaturan</span>
          </button>
        </div>
      </form>
    </AdminShell>
  );
}

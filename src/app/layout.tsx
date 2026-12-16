import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import { CartProvider } from "@/context/CartContext";
import { getPublicBrandSettings } from "@/lib/db";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const space = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const brand = getPublicBrandSettings();
  return {
    title: {
      default: `${brand.brandName} — ${brand.brandTagline}`,
      template: `%s | ${brand.brandName}`,
    },
    description:
      "Temukan dan tebus foto acara terbaik Anda dalam kualitas asli resolusi penuh tanpa watermark dengan pembayaran QRIS.",
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="id"
      className={`${jakarta.variable} ${space.variable} ${jetbrains.variable}`}
    >
      <body className="min-h-screen bg-[#FAF9F6] text-zinc-900 antialiased selection:bg-amber-200 selection:text-zinc-950">
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}

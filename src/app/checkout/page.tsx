import { CheckoutClient } from "@/components/CheckoutClient";
import { Navbar } from "@/components/Navbar";
import { getPublicBrandSettings } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function CheckoutPage() {
  const brand = getPublicBrandSettings();
  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      <Navbar brandName={brand.brandName} />
      <CheckoutClient
        uniqueCodeEnabled={brand.qrisUniqueCodeEnabled}
        cashEnabled={brand.cashEnabled}
      />
    </div>
  );
}

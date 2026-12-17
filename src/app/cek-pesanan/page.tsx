import { LookupOrderClient } from "@/components/LookupOrderClient";
import { Navbar } from "@/components/Navbar";
import { getPublicBrandSettings } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function CekPesananPage() {
  const brand = getPublicBrandSettings();
  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      <Navbar brandName={brand.brandName} />
      <LookupOrderClient
        brandName={brand.brandName}
        adminWhatsapp={brand.adminWhatsapp}
      />
    </div>
  );
}

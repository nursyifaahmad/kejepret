import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["sharp", "archiver", "jsqr"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;

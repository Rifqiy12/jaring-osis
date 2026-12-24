import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["argon2", "sharp", "playwright-core", "pg"],
};

export default nextConfig;

import type { NextConfig } from "next";

// Sin telemetría (scripts/next.mjs fija NEXT_TELEMETRY_DISABLED=1), sin imágenes remotas ni CDN.
const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  images: { unoptimized: true, remotePatterns: [] },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default config;

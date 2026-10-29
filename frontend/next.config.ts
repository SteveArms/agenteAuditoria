import type { NextConfig } from "next";

const api = (process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
const dev = process.env.NODE_ENV !== "production";

// Política de contenido sin orígenes externos. Next.js necesita scripts y estilos en línea para hidratar la
// página; en desarrollo, además, eval y WebSocket para la recarga en caliente.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  `connect-src 'self' ${api}${dev ? " ws://127.0.0.1:* ws://localhost:*" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

// Sin telemetría (scripts/next.mjs fija NEXT_TELEMETRY_DISABLED=1), sin imágenes remotas ni CDN.
const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Sin la burbuja «N» de Next.js en desarrollo; los errores de compilación siguen apareciendo.
  devIndicators: false,
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  images: { unoptimized: true, remotePatterns: [] },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Content-Security-Policy", value: csp },
        ],
      },
    ];
  },
};

export default config;

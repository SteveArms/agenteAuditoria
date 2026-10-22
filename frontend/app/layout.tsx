import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";

import { Providers } from "@/components/Providers";
import { Shell } from "@/components/Shell";

import "./globals.css";

// Fuente local (OFL, app/fonts/OFL.txt); nunca se descarga de un CDN.
const josefin = localFont({ src: "./fonts/JosefinSans.ttf", variable: "--font-josefin", display: "swap" });

export const metadata: Metadata = {
  title: "Agente de Derechos DSAR",
  description: "Expedientes de derechos de los titulares con revisión humana (ISO/IEC 27701, Ley 29733).",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={josefin.variable}>
      <body>
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}

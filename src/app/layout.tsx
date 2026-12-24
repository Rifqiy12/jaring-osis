import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { I18nProvider } from "@/lib/i18n";
import { SpiderWebCanvas } from "@/components/SpiderWebCanvas";
import { Navbar } from "@/components/Navbar";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["400", "500", "600", "700"],
});
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space",
  weight: ["500", "700"],
});
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["500", "700"],
});

export const metadata: Metadata = {
  title: "Jaring OSIS — Portal Resmi OSIS",
  description:
    "Portal OSIS bertema Spider-Man dengan pelaporan terverifikasi 3/3 Pengurus Utama, 9 Seksi Bidang, dan arsip PDF resmi.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${jakarta.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable}`}
    >
      <body>
        <I18nProvider>
          <SpiderWebCanvas />
          <Navbar />
          <main style={{ position: "relative", zIndex: 1 }}>{children}</main>
        </I18nProvider>
      </body>
    </html>
  );
}

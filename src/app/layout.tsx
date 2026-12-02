import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "THE VEIL", description: "6인 심리전 파티 게임" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0b0d10" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}

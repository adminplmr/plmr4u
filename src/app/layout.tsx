import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PLMR4U • Pusat Latihan Memandu Rembau",
  description:
    "Portal Tempahan Jadual Kelas Memandu • Pusat Latihan Memandu Rembau",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "PLMR4U",
  },
  icons: {
    icon: "/plmr-logo.png",
    shortcut: "/plmr-logo.png",
    apple: "/plmr-logo.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#4f46e5",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ms">
      <body className="min-h-screen bg-slate-100 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
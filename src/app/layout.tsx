import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-corporate",
});

export const metadata: Metadata = {
  title: "PLMR4U | Portal Pengurusan Latihan & Jadual",
  description: "Sistem pengurusan jadual dan latihan pusat latihan memandu.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ms" className={plusJakartaSans.variable}>
      <body className="bg-slate-100 font-sans text-slate-900 antialiased selection:bg-indigo-100 selection:text-indigo-950">
        {children}
      </body>
    </html>
  );
}
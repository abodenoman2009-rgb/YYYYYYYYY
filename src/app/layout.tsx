import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "IBB 3D EARTH | أرض إب ثلاثية الأبعاد",
  description: "استكشف محافظة إب ثلاثية الأبعاد — خرائط حقيقية من OpenStreetMap مع تضاريس ومبانٍ ثلاثية الأبعاد",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="bg-slate-950 text-slate-100 antialiased">{children}</body>
    </html>
  );
}

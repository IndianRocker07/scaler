import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Doto } from "next/font/google";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });
const doto = Doto({ subsets: ["latin"], variable: "--font-doto", display: "swap", axes: ["ROND"] });

export const metadata: Metadata = {
  title: "Grill — voice viva & interview examiner",
  description: "Speak your answers in any mix of languages. Get grilled in real time. See every keyword you hit or missed.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f5" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0c" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-mode="viva" className={`${geist.variable} ${geistMono.variable} ${doto.variable}`} suppressHydrationWarning>
      <body>
        {children}
      </body>
    </html>
  );
}

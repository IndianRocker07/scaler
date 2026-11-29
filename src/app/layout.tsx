import type { Metadata } from "next";
import { Silkscreen, Pixelify_Sans, VT323 } from "next/font/google";
import "./globals.css";

const silk = Silkscreen({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-silk", display: "swap" });
const pixelify = Pixelify_Sans({ subsets: ["latin"], variable: "--font-pixelify", display: "swap" });
const vt = VT323({ weight: "400", subsets: ["latin"], variable: "--font-vt", display: "swap" });

export const metadata: Metadata = {
  title: "GRILL.SYS - voice viva and interview examiner",
  description: "Speak your answers. Get grilled in real time. See every keyword you hit or missed.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-mode="viva" className={`${silk.variable} ${pixelify.variable} ${vt.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}

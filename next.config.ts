import type { NextConfig } from "next";

// STATIC_EXPORT=1 builds a static site into out/ (Cloudflare Pages). Default is the server build (Docker).
const config: NextConfig = {
  reactStrictMode: true,
  ...(process.env.STATIC_EXPORT === "1" ? { output: "export", images: { unoptimized: true } } : {}),
};
export default config;

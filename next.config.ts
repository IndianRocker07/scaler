import type { NextConfig } from "next";

// Static export into out/ for Cloudflare; the default is the server build used by Docker (`next start`).
// Cloudflare's build sets WORKERS_CI=1 (Workers Builds) or CF_PAGES=1 (Pages), so the dashboard's
// plain `npx next build` produces out/ without any extra env vars. STATIC_EXPORT=1 forces it locally.
const isCloudflareBuild = process.env.WORKERS_CI === "1" || process.env.CF_PAGES === "1";
const staticExport = process.env.STATIC_EXPORT === "1" || isCloudflareBuild;

const config: NextConfig = {
  reactStrictMode: true,
  ...(staticExport ? { output: "export", images: { unoptimized: true } } : {}),
};
export default config;

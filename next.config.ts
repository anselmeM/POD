import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Dev-only: allow loading dev assets from 127.0.0.1 / LAN IP as well as
  // localhost (Next 16 blocks cross-origin dev chunks by default, which
  // renders a blank page when accessed via those hosts). No effect in prod.
  allowedDevOrigins: ["127.0.0.1", "192.168.18.68"],
};

export default nextConfig;
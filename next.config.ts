import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Dev-only: allow loading dev assets from 127.0.0.1 / LAN IP as well as
  // localhost (Next 16 blocks cross-origin dev chunks by default, which
  // renders a blank page when accessed via those hosts). No effect in prod.
  allowedDevOrigins: ["127.0.0.1", "192.168.18.68"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Defense-in-depth headers for every route (the raw custom-HTML
          // route also sets its own CSP sandbox + nosniff).
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        // The authenticated dashboard must never be framed (clickjacking).
        source: "/dashboard/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        ],
      },
    ];
  },
};

export default nextConfig;

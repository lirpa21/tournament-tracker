import type { NextConfig } from "next";

// Security headers applied to every route.
// A full Content-Security-Policy is intentionally NOT set yet: Supabase realtime
// (wss), image/PDF export and inline styles need careful allow-listing first.
// `frame-ancestors 'none'` is safe on its own and blocks clickjacking.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;

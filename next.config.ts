import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: '/:path*', headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Content-Security-Policy', value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'" },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ] },
      ...['/admin/:path*', '/api/admin/:path*', '/garage-access/:path*', '/confirmation/:path*', '/cart', '/checkout', '/api/cart/:path*', '/api/checkout/:path*'].map(source => ({
        source, headers: [
          { key: 'Cache-Control', value: 'private, no-store' },
          // Native form POSTs send Origin: null under no-referrer. Preserve the
          // origin on same-origin requests without sending a referrer off-site.
          { key: 'Referrer-Policy', value: source === '/garage-access/:path*' || source === '/confirmation/:path*' ? 'no-referrer' : 'same-origin' },
        ],
      })),
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
    ],
  },
};

export default nextConfig;

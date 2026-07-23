/** @type {import('next').NextConfig} */
const nextConfig = {
  // Dev-only proxy: forwards /api/* from the Next.js dev server (:3000) to the
  // Django backend (:8000) so that NEXT_PUBLIC_API_URL=/api/v1 works SAME-ORIGIN
  // in local dev — no CORS preflight, no ERR_FAILED. In production Nginx already
  // proxies /api/ to 127.0.0.1:8000, so this rewrite is only needed in dev.
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.BACKEND_URL || "http://localhost:8000"}/api/:path*`,
      },
    ];
  },
};
export default nextConfig;

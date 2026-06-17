import type { NextConfig } from "next";

// Baseline security headers on every response (SPEC 03 §8). CSP keeps default-src 'self',
// a scoped connect-src (same-origin + Supabase), and frame-ancestors 'none' (clickjacking).
const baseHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const csp = (directives: string[]) => ({
  key: "Content-Security-Policy",
  value: directives.join("; "),
});

const appCsp = csp([
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
]);

// /api-docs renders Swagger UI from the unpkg CDN — allow that origin (scripts/styles/
// fonts + blob workers) ONLY on this route; the rest of the app stays strict.
const apiDocsCsp = csp([
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://unpkg.com",
  "style-src 'self' 'unsafe-inline' https://unpkg.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://unpkg.com",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://unpkg.com",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
]);

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/api-docs", headers: [...baseHeaders, apiDocsCsp] },
      // The strict rule EXCLUDES /api-docs so the browser doesn't intersect two CSPs.
      { source: "/((?!api-docs).*)", headers: [...baseHeaders, appCsp] },
    ];
  },
};

export default nextConfig;
